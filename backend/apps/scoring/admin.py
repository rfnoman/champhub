from django.contrib import admin
from unfold.admin import ModelAdmin, TabularInline

from .models import (
    MatchReviewPrompt,
    MatchTeam,
    MatchTeamPlayer,
    MotmVote,
    PeerRating,
    PlayerStat,
    Scorecard,
    ScorecardEvent,
)


class MatchTeamPlayerInline(TabularInline):
    model = MatchTeamPlayer
    extra = 0
    # `MatchPlayer` is edited inline on `Match` and has no admin of its own, so it
    # cannot be an autocomplete target; a raw id keeps the page usable regardless.
    raw_id_fields = ("match_player",)


@admin.register(MatchTeam)
class MatchTeamAdmin(ModelAdmin):
    list_display = ("match", "side", "name", "captain")
    list_filter = ("side",)
    search_fields = ("match__id", "name")
    autocomplete_fields = ("match", "captain")
    inlines = [MatchTeamPlayerInline]


class PlayerStatInline(TabularInline):
    model = PlayerStat
    extra = 0
    autocomplete_fields = ("player", "stat_definition")


class ScorecardEventInline(TabularInline):
    model = ScorecardEvent
    extra = 0
    # Append-only history.
    readonly_fields = ("from_status", "to_status", "actor", "note", "created_at")
    can_delete = False

    def has_add_permission(self, request, obj=None) -> bool:
        return False


@admin.register(Scorecard)
class ScorecardAdmin(ModelAdmin):
    list_display = (
        "match",
        "team_a_score",
        "team_b_score",
        "status",
        "verified_by_staff",
        "motm",
    )
    list_filter = ("status", "verified_by_staff", "auto_confirmed")
    search_fields = ("match__id",)
    autocomplete_fields = ("match", "scorer", "confirmed_by", "resolved_by", "motm")
    # Status moves only through apps.scoring.services.
    readonly_fields = (
        "status",
        "result",
        "submitted_at",
        "confirmed_at",
        "locked_at",
        "motm_closed_at",
        "created_at",
        "updated_at",
    )
    inlines = [PlayerStatInline, ScorecardEventInline]


@admin.register(MotmVote)
class MotmVoteAdmin(ModelAdmin):
    list_display = ("match", "voter", "nominee", "created_at")
    search_fields = ("match__id",)
    autocomplete_fields = ("match", "voter", "nominee")


@admin.register(PeerRating)
class PeerRatingAdmin(ModelAdmin):
    # Deliberately does not list the rater: peer ratings are anonymous to recipients,
    # and support should not casually see who said what either.
    list_display = ("match", "ratee", "overall", "timeliness", "attitude", "liked", "created_at")
    list_filter = ("overall", "timeliness", "attitude", "liked")
    search_fields = ("match__id",)
    autocomplete_fields = ("match", "rater", "ratee")


@admin.register(MatchReviewPrompt)
class MatchReviewPromptAdmin(ModelAdmin):
    """Who was asked to review a match, and what they did about it (DECISIONS D111).

    Read-only in effect: support's question is "was this player ever asked", and
    answering it does not involve editing the answer.
    """

    list_display = ("match", "player", "closes_at", "dismissed_at", "completed_at")
    list_filter = ("closes_at",)
    search_fields = ("match__id",)
    autocomplete_fields = ("match", "player")
    readonly_fields = ("closes_at", "dismissed_at", "completed_at")
