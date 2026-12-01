"""Female-only bookings and who gets near one (DECISIONS D113, tasks.md).

The feature is one boolean on a booking and a predicate asked at every door, so the
tests that matter are the doors: making the booking, the board, a link, a request, an
invitation, a squad roster, and the add that every one of those funnels into.

A profile with **no** gender is tested as carefully as a male one. It is the default —
the field is optional — so "blank is not female" is the rule most likely to be softened
by accident, and softening it is what would make the whole setting meaningless.
"""

from __future__ import annotations

import pytest
from django.core.exceptions import ValidationError

from apps.accounts.tests.factories import UserFactory
from apps.bookings.services import create_booking
from apps.bookings.tests.factories import bookable_ground, next_offered_start
from apps.matches.models import MatchPlayer
from apps.matches.selectors import board_matches
from apps.matches.services import (
    add_player,
    can_request_to_join,
    can_view_match,
    invite_player,
    request_to_join,
)
from apps.matches.tests.factories import make_match, make_squad
from apps.players.models import PlayerProfile
from apps.players.services import get_or_create_profile

pytestmark = pytest.mark.django_db


def player(gender: str = "") -> object:
    """An account whose profile says this about its gender (or says nothing)."""
    user = UserFactory()
    profile = get_or_create_profile(user)
    profile.gender = gender
    profile.save(update_fields=["gender"])
    # The predicate reads `user.player_profile`, which Django caches on first access.
    user.refresh_from_db()
    return user


def woman():
    return player(PlayerProfile.Gender.FEMALE)


def man():
    return player(PlayerProfile.Gender.MALE)


class TestMakingOne:
    def test_a_female_player_can_book_a_female_only_slot(self):
        match = make_match(booker=woman(), women_only=True)

        assert match.booking.women_only is True
        assert match.women_only is True

    def test_a_male_player_cannot(self):
        with pytest.raises(ValidationError) as refusal:
            make_match(booker=man(), women_only=True)

        assert "women_only" in refusal.value.message_dict

    def test_nor_can_a_player_who_never_answered_the_question(self):
        """The default state of the field, and the one that must not slip through."""
        with pytest.raises(ValidationError) as refusal:
            make_match(booker=player(), women_only=True)

        assert "women_only" in refusal.value.message_dict
        # The message has to say what to do about it, not just no.
        assert "gender" in str(refusal.value.message_dict["women_only"][0])

    def test_an_ordinary_booking_is_unaffected(self):
        assert make_match(booker=man()).women_only is False

    def test_staff_may_set_it_for_a_guest_at_the_counter(self):
        """Nobody with an account is on that roster, so there is nothing to check.

        The booking belongs to the staff member (D108) and the person it is for has no
        profile to read a gender off. Refusing here would mean a turf running a ladies'
        hour could not take a walk-in for it.
        """
        ground, sport_format = bookable_ground()
        cashier = man()

        booking = create_booking(
            user=cashier,
            ground=ground,
            start=next_offered_start(ground=ground, sport_format=sport_format),
            sport_format=sport_format,
            women_only=True,
            booked_for_name="Nabila",
            booked_for_phone="01711234567",
        )

        assert booking.women_only is True
        # And the cashier is not on the roster they just created.
        assert booking.match.players.count() == 0


class TestGettingIn:
    def test_a_female_player_may_ask_to_join(self):
        match = make_match(booker=woman(), women_only=True)

        allowed, reason = can_request_to_join(match=match, user=woman())

        assert allowed, reason

    def test_a_male_player_may_not_and_is_told_why(self):
        match = make_match(booker=woman(), women_only=True)

        allowed, reason = can_request_to_join(match=match, user=man())

        assert not allowed
        assert reason == "This match is for female players only."

    def test_the_request_itself_is_refused_too(self):
        """The reason, not just the button, has to be enforced server-side."""
        match = make_match(booker=woman(), women_only=True)

        with pytest.raises(ValidationError):
            request_to_join(match=match, user=man())

    def test_a_male_player_cannot_be_invited(self):
        organiser = woman()
        match = make_match(booker=organiser, women_only=True)

        with pytest.raises(ValidationError) as refusal:
            invite_player(match=match, invited_by=organiser, player=man())

        assert refusal.value.message_dict["player"] == ["This match is for female players only."]

    def test_a_female_player_can_be(self):
        organiser = woman()
        match = make_match(booker=organiser, women_only=True)

        invite = invite_player(match=match, invited_by=organiser, player=woman())

        assert invite.pk is not None

    def test_the_roster_is_the_last_door(self):
        """`add_player` is what every path funnels into, so it checks for itself.

        Staff adds, a claim being approved, a future path nobody has written yet — all
        of them end here, and this is the assertion that covers the ones that do not
        exist yet.
        """
        match = make_match(booker=woman(), women_only=True)

        with pytest.raises(ValidationError) as refusal:
            add_player(match=match, player=man(), source=MatchPlayer.Source.STAFF)

        assert "player" in refusal.value.message_dict

    def test_a_squad_booking_leaves_the_men_off_the_roster(self):
        leader = woman()
        her = woman()
        him = man()
        squad = make_squad(leader=leader, members=[her, him])

        match = make_match(booker=leader, squad=squad, women_only=True)

        roster = {entry.player_id for entry in match.players.all()}
        assert leader.id in roster
        assert her.id in roster
        assert him.id not in roster

    def test_the_same_squad_fills_normally_without_the_flag(self):
        leader = woman()
        him = man()
        squad = make_squad(leader=leader, members=[him])

        match = make_match(booker=leader, squad=squad)

        assert him.id in {entry.player_id for entry in match.players.all()}


class TestSeeingIt:
    def test_it_is_on_the_board_for_a_female_player(self):
        match = make_match(booker=woman(), women_only=True)

        assert match in board_matches(user=woman())

    def test_it_is_not_on_the_board_for_anybody_else(self):
        match = make_match(booker=woman(), women_only=True)

        assert match not in board_matches(user=man())
        assert match not in board_matches(user=player())

    def test_an_ordinary_match_is_on_both_boards(self):
        match = make_match(booker=man())

        assert match in board_matches(user=man())
        assert match in board_matches(user=woman())

    def test_a_female_player_can_ask_for_only_those(self):
        mixed = make_match(booker=man())
        hers = make_match(booker=woman(), women_only=True)
        reader = woman()

        only = list(board_matches(user=reader, women_only=True))

        assert hers in only
        assert mixed not in only

    def test_and_for_everything_but_those(self):
        mixed = make_match(booker=man())
        hers = make_match(booker=woman(), women_only=True)
        reader = woman()

        without = list(board_matches(user=reader, women_only=False))

        assert mixed in without
        assert hers not in without

    def test_a_shared_link_answers_the_same_way_as_the_board(self):
        """Hiding it from the board and not from a URL would hide nothing.

        The card carries the turf, the hour and who is coming; a pasted link carries all
        three and the roster's names besides.
        """
        match = make_match(booker=woman(), women_only=True)

        assert can_view_match(match=match, user=woman()) is True
        assert can_view_match(match=match, user=man()) is False

    def test_the_organiser_always_sees_her_own(self):
        organiser = woman()
        match = make_match(booker=organiser, women_only=True)

        assert can_view_match(match=match, user=organiser) is True
        # And it is not on her board, for the ordinary reason: she is already in it.
        assert match not in board_matches(user=organiser)


class TestOverTheApi:
    """The same rules, through the endpoints the apps actually call."""

    @pytest.fixture
    def client(self):
        from rest_framework.test import APIClient

        return APIClient()

    def test_booking_one_and_reading_the_flag_back(self, client):
        ground, sport_format = bookable_ground()
        client.force_authenticate(woman())

        response = client.post(
            "/api/v1/bookings",
            {
                "ground_id": str(ground.id),
                "sport_format_id": str(sport_format.id),
                "start": next_offered_start(ground=ground, sport_format=sport_format).isoformat(),
                "women_only": True,
            },
            format="json",
        )

        assert response.status_code == 201, response.data
        assert response.data["women_only"] is True

    def test_a_male_booker_gets_a_400_naming_the_field(self, client):
        ground, sport_format = bookable_ground()
        client.force_authenticate(man())

        response = client.post(
            "/api/v1/bookings",
            {
                "ground_id": str(ground.id),
                "sport_format_id": str(sport_format.id),
                "start": next_offered_start(ground=ground, sport_format=sport_format).isoformat(),
                "women_only": True,
            },
            format="json",
        )

        assert response.status_code == 400
        assert "women_only" in response.data

    def test_the_board_endpoint_hides_it(self, client):
        match = make_match(booker=woman(), women_only=True)

        client.force_authenticate(man())
        ids = {row["id"] for row in client.get("/api/v1/matches/board").data}
        assert str(match.id) not in ids

        client.force_authenticate(woman())
        rows = client.get("/api/v1/matches/board").data
        mine = next(row for row in rows if row["id"] == str(match.id))
        assert mine["women_only"] is True

    def test_the_match_itself_is_a_404_to_an_ineligible_reader(self, client):
        match = make_match(booker=woman(), women_only=True)
        client.force_authenticate(man())

        assert client.get(f"/api/v1/matches/{match.id}").status_code == 404

    def test_a_bad_filter_value_is_a_400_not_a_500(self, client):
        client.force_authenticate(woman())

        assert client.get("/api/v1/matches/board?women_only=maybe").status_code == 400
