"""The admin has its own hostname, and is the root of it (DECISIONS D112).

Production serves the admin at `https://admin.champhub.fit/` and the API at
`api.champhub.fit`, and `deploy/Caddyfile` refuses `/admin*` on the second. These pin
the Django half: the hostname chooses the URLconf, so the admin is at `/` on its own
name, the API is not routed there at all, and `/admin/` is a 404 on the API's name.
"""

from __future__ import annotations

import pytest
from django.test import Client
from django.urls import reverse

pytestmark = pytest.mark.django_db

ADMIN_HOST = "admin.example.test"
API_HOST = "api.example.test"


@pytest.fixture
def split(settings):
    """The production shape: two hostnames, the admin on one of them."""
    settings.ADMIN_HOSTNAME = ADMIN_HOST
    settings.ALLOWED_HOSTS = [ADMIN_HOST, API_HOST, "testserver"]
    return settings


class TestTheAdminHostname:
    def test_the_login_page_is_at_the_root_of_it(self, split):
        response = Client().get("/login/", HTTP_HOST=ADMIN_HOST)

        assert response.status_code == 200

    def test_the_root_is_the_admin_itself(self, split):
        # Signed out, the admin index sends you to its login page — and the point of
        # this test is *where* it sends you: one level down from the root, not
        # `/admin/login/`.
        response = Client().get("/", HTTP_HOST=ADMIN_HOST)

        assert response.status_code == 302
        assert response["Location"].startswith("/login/")

    def test_the_links_it_renders_are_rooted_there(self, split):
        # `reverse()` follows the request's URLconf, which is what makes the whole page
        # work: a template that reversed `/admin/...` here would send every click to a
        # 404.
        response = Client().get("/login/", HTTP_HOST=ADMIN_HOST)

        assert reverse("admin:index", urlconf=split.ADMIN_ROOT_URLCONF) == "/"
        assert b'action="/login/"' in response.content
        # Its assets are absolute paths that WhiteNoise serves whatever the URLconf is,
        # which is why the proxy can send this whole hostname to one place.
        assert b'href="/static/' in response.content

    def test_the_api_is_not_reachable_on_it(self, split):
        # Not a rule in the proxy and not a path match: the URLconf this hostname
        # resolves against has no API in it, so nothing of DRF's runs. What answers is
        # the admin's own catch-all, which sends an anonymous visitor to the login page
        # — never a health payload or a list of turfs.
        for path in ("/api/v1/health", "/api/v1/turfs"):
            response = Client().get(path, HTTP_HOST=ADMIN_HOST)

            assert response.status_code == 302, path
            assert response["Location"].startswith("/login/"), path

    def test_an_old_prefixed_link_lands_on_the_login_page(self, split):
        # There is no `/admin/*` → `/*` redirect, deliberately: with the admin at the
        # root, `/admin/` is itself an admin path — the app index for
        # `django.contrib.admin`'s own models — and a redirect would break
        # `/admin/logentry/` the day somebody registers it. The catch-all means an old
        # link is still not a dead end.
        response = Client().get("/admin/login/", HTTP_HOST=ADMIN_HOST)

        assert response.status_code == 302
        assert response["Location"].startswith("/login/")

    def test_the_comparison_ignores_the_port_and_the_case(self, split):
        response = Client().get("/login/", HTTP_HOST=f"{ADMIN_HOST.upper()}:8000")

        assert response.status_code == 200


class TestTheApiHostname:
    def test_the_admin_is_refused_there(self, split):
        # 404 and not a redirect or a 403: the hostname every player's phone talks to
        # should not confirm that there is an admin anywhere.
        for path in ("/admin/", "/admin/login/", "/admin"):
            response = Client().get(path, HTTP_HOST=API_HOST)

            assert response.status_code == 404, path

    def test_the_api_is_untouched(self, split):
        response = Client().get("/api/v1/health", HTTP_HOST=API_HOST)

        assert response.status_code in (200, 503)


class TestOneHostname:
    def test_unset_leaves_the_admin_at_the_path_it_has_always_been(self, settings):
        # Development, the test suite, and any deployment on one hostname.
        settings.ADMIN_HOSTNAME = ""
        settings.ALLOWED_HOSTS = [API_HOST, "testserver"]

        response = Client().get("/admin/login/", HTTP_HOST=API_HOST)

        assert response.status_code == 200
