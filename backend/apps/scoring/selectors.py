"""Read-side queries for scorecards (CLAUDE.md)."""

from __future__ import annotations

from django.db.models import Prefetch, QuerySet

from apps.core.utils import now

from .models import (
    MatchResult,
    MatchReviewPrompt,
    MatchTeam,
    MatchTeamPlayer,
    PeerRating,
    PlayerStat,
    Scorecard,
    ScorecardEvent,
    ScorecardStatus,
    TeamSide,
)


def _with_related(queryset: QuerySet[Scorecard]) -> QuerySet[Scorecard]:
    return queryset.select_related(
        "match",
        "match__booking",
        "match__booking__ground",
        "match__booking__ground__turf",
        "match__sport",
        "scorer",
        "motm",
        "motm__player_profile",
    ).prefetch_related(
        Prefetch(
            "match__teams",
            queryset=MatchTeam.objects.select_related("captain").prefetch_related(
                Prefetch(
                    "players",
                    queryset=MatchTeamPlayer.objects.select_related(
                        "match_player__player", "match_player__player__player_profile"
                    ),
                )
            ),
        ),
        Prefetch(
            "player_stats",
            queryset=PlayerStat.objects.select_related(
                "stat_definition", "player", "player__player_profile"
            ),
        ),
    )


def scorecard_queryset() -> QuerySet[Scorecard]:
    return _with_related(Scorecard.objects.all()).prefetch_related(
        Prefetch("events", queryset=ScorecardEvent.objects.select_related("actor"))
    )


def public_scorecard_queryset() -> QuerySet[Scorecard]:
    """Locked scorecards only — a shared link must never show an unsettled result."""
    return _with_related(Scorecard.objects.filter(status=ScorecardStatus.LOCKED))


def player_results(user, *, limit: int = 20) -> list[dict]:
    """A player's recent locked results, from their own side's point of view.

    "Won 3–1" means nothing without knowing which side they were on, so the outcome is
    resolved per player rather than left for the client to work out.
    """
    sides = {
        entry.team.match_id: entry.team.side
        for entry in MatchTeamPlayer.objects.filter(match_player__player=user).select_related(
            "team"
        )
    }

    scorecards = (
        public_scorecard_queryset()
        .filter(match__players__player=user)
        .order_by("-match__booking__time_range")
        .distinct()[:limit]
    )

    rows = []
    for scorecard in scorecards:
        side = sides.get(scorecard.match_id, "")
        if not side or not scorecard.result:
            outcome = "unknown"
        elif scorecard.result == MatchResult.DRAW:
            outcome = "draw"
        elif (scorecard.result == MatchResult.TEAM_A and side == TeamSide.A) or (
            scorecard.result == MatchResult.TEAM_B and side == TeamSide.B
        ):
            outcome = "win"
        else:
            outcome = "loss"

        rows.append(
            {
                "match_id": scorecard.match_id,
                "scorecard_id": scorecard.id,
                "sport": scorecard.match.sport.display_name,
                "turf_name": scorecard.match.booking.ground.turf.name,
                "played_at": scorecard.match.starts_at,
                "team_a_score": scorecard.team_a_score,
                "team_b_score": scorecard.team_b_score,
                "result": scorecard.result,
                "my_side": side,
                "outcome": outcome,
                "is_motm": scorecard.motm_id == user.id,
                "verified_by_staff": scorecard.verified_by_staff,
            }
        )
    return rows


# ---------------------------------------------------------------------------
# Post-match reviews (DECISIONS D111)
# ---------------------------------------------------------------------------
def match_review(*, match, user) -> dict:
    """Everything one player needs to review the others after one match.

    The single shape behind all three places the sheet appears — the pop-up, the match's
    own review page and the scorecard — so they cannot drift apart. It carries the
    roster *and* what this reader already gave, because saving replaces a rating rather
    than adding to it: a sheet that came back blank would silently offer to clear every
    star and sticker they had already handed out.

    Nothing in it says what anybody else gave. The reviews are anonymous to their
    recipients (DOMAIN §7), and that includes being anonymous in the payload.
    """
    from apps.core.utils import player_label
    from apps.ratings.models import PlayerTagAward

    from .services import review_window

    opens_at, closes_at = review_window(match)

    mine = {
        rating.ratee_id: rating for rating in PeerRating.objects.filter(match=match, rater=user)
    }
    tags: dict = {}
    for award in PlayerTagAward.objects.filter(match=match, giver=user).select_related("tag"):
        tags.setdefault(award.receiver_id, []).append(award.tag.key)

    players = []
    for entry in match.players.select_related("player__player_profile"):
        if entry.player_id == user.id:
            continue
        profile = getattr(entry.player, "player_profile", None)
        # A roster row with no profile behind it is a walk-in the counter added who has
        # no account yet (D108). There is nothing to attach a review to.
        if profile is None:
            continue
        rating = mine.get(entry.player_id)
        players.append(
            {
                "profile_id": profile.id,
                "name": player_label(entry.player),
                "review": (
                    {
                        "overall": rating.overall,
                        "timeliness": rating.timeliness,
                        "attitude": rating.attitude,
                        "liked": rating.liked,
                        "tags": sorted(tags.get(entry.player_id, [])),
                    }
                    if rating
                    else None
                ),
            }
        )

    moment = now()
    return {
        "match_id": match.id,
        "sport": match.sport.display_name,
        "turf_name": match.booking.ground.turf.name,
        "played_at": match.starts_at,
        "opens_at": opens_at,
        "closes_at": closes_at,
        "is_open": opens_at <= moment < closes_at,
        # So a client can tell "not yet" from "too late" without reading a clock of its
        # own: one message for both would be wrong half the time, and a React component
        # may not call `Date.now()` while it renders.
        "has_opened": opens_at <= moment,
        "players": players,
    }


def pending_review_prompts(*, user) -> list[dict]:
    """The surveys this player has been asked for and has neither answered nor closed.

    Carries the whole sheet rather than a list of match ids: the pop-up has to be able
    to open straight into the names, and a client fetching a match per prompt would show
    an empty sheet while it did. Dismissed and completed prompts are gone from it by
    definition — a pop-up that comes back after it was closed is the reason people
    install ad blockers.
    """
    prompts = (
        MatchReviewPrompt.objects.filter(
            player=user,
            dismissed_at__isnull=True,
            completed_at__isnull=True,
            closes_at__gt=now(),
        )
        .select_related("match", "match__booking__ground__turf", "match__sport")
        .order_by("-created_at")
    )

    rows = []
    for prompt in prompts:
        review = match_review(match=prompt.match, user=user)
        # Nobody left to review: the other names were walk-ins without accounts.
        if review["players"]:
            rows.append(review)
    return rows
