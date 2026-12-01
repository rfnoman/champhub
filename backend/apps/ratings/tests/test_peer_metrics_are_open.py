"""Who may read what other players said about somebody (tasks.md).

The peer-given metrics — how they played, whether they turned up, what they were like —
and the stickers that come with them are **open to every signed-in player**, and they
are on the owner's own profile too.

Both halves need pinning, and neither was before. The reading is the whole point of
collecting them: "will this stranger turn up on time" is a question asked by somebody who
has never played with them, so an answer only their own teammates could read would be
worth nothing. And the owner reading their own is the half that is easy to lose by
accident, because every *writing* path is deliberately closed to them (D111) and the
obvious way to enforce that is a check on the profile, not on the verb.

What stays shut is who said it. These tests assert that too — an average and a count,
never a name.
"""

from __future__ import annotations

import pytest
from rest_framework.test import APIClient

from apps.accounts.tests.factories import UserFactory
from apps.players.services import get_or_create_profile
from apps.scoring.services import open_match_reviews
from apps.scoring.tests.factories import played_match

pytestmark = pytest.mark.django_db


@pytest.fixture
def reviewed():
    """A player two teammates rated, and the profile that has to show it."""
    match = played_match(players=4)
    roster = [entry.player for entry in match.players.order_by("created_at")]
    ratee = get_or_create_profile(roster[1])
    open_match_reviews()

    client = APIClient()
    for rater in (roster[0], roster[2]):
        client.force_authenticate(rater)
        response = client.post(
            f"/api/v1/matches/{match.id}/peer-ratings",
            {
                "ratings": [
                    {
                        "player_id": str(ratee.id),
                        "overall": 5,
                        "timeliness": 4,
                        "attitude": 5,
                        "liked": True,
                        "tags": ["cool_as_cucumber"],
                    }
                ]
            },
            format="json",
        )
        assert response.status_code == 200, response.data

    return ratee, roster


class TestAnyPlayerMayRead:
    def test_a_stranger_sees_the_metrics(self, reviewed):
        """Somebody who was not in that match and has never met them."""
        ratee, _ = reviewed
        client = APIClient()
        client.force_authenticate(UserFactory())

        response = client.get(f"/api/v1/players/{ratee.id}/peer-metrics")

        assert response.status_code == 200, response.data
        metrics = {row["key"]: row for row in response.data["metrics"]}
        assert metrics["timeliness"]["stars"] == 4.0
        assert metrics["attitude"]["stars"] == 5.0
        assert response.data["likes"] == 2
        assert response.data["reviews"] == 2

    def test_a_stranger_sees_the_stickers(self, reviewed):
        ratee, _ = reviewed
        client = APIClient()
        client.force_authenticate(UserFactory())

        response = client.get(f"/api/v1/players/{ratee.id}/tags")

        assert response.status_code == 200, response.data
        assert response.data[0]["key"] == "cool_as_cucumber"
        assert response.data[0]["count"] == 2

    def test_the_player_sees_their_own(self, reviewed):
        """The thing they cannot set, and can read.

        Not a courtesy either: a punctuality score nobody can see is a score nobody can
        act on, and the point of collecting it is that it changes behaviour.
        """
        ratee, roster = reviewed
        client = APIClient()
        client.force_authenticate(roster[1])

        metrics = client.get(f"/api/v1/players/{ratee.id}/peer-metrics")
        tags = client.get(f"/api/v1/players/{ratee.id}/tags")

        assert metrics.status_code == 200
        assert metrics.data["reviews"] == 2
        assert tags.status_code == 200
        assert tags.data[0]["count"] == 2

    def test_a_signed_out_visitor_still_is_not_a_player(self, reviewed):
        """Open to players, not to the internet — the door every profile sits behind."""
        ratee, _ = reviewed

        assert APIClient().get(f"/api/v1/players/{ratee.id}/peer-metrics").status_code == 401
        assert APIClient().get(f"/api/v1/players/{ratee.id}/tags").status_code == 401


class TestWhoSaidItStaysShut:
    def test_no_payload_names_a_reviewer(self, reviewed):
        ratee, roster = reviewed
        client = APIClient()
        client.force_authenticate(roster[1])

        metrics = client.get(f"/api/v1/players/{ratee.id}/peer-metrics").data
        tags = client.get(f"/api/v1/players/{ratee.id}/tags").data

        body = f"{metrics}{tags}"
        for reviewer in (roster[0], roster[2]):
            assert str(reviewer.id) not in body
            assert reviewer.email not in body
        assert "giver" not in body
