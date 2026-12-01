"""Request middleware.

Only one thing lives here: which front door a hostname is. Everything else this project
does per request is either a DRF concern (throttling, permissions) or a setting Django's
own middleware already reads.
"""

from __future__ import annotations

from collections.abc import Callable

from django.conf import settings
from django.http import Http404, HttpRequest, HttpResponse
from django.http.request import split_domain_port
from django.urls import NoReverseMatch, reverse


def admin_url_prefix() -> str:
    """Where `config.urls` mounts the admin, with a trailing slash."""
    try:
        return reverse("admin:index", urlconf=settings.ROOT_URLCONF)
    except NoReverseMatch:  # pragma: no cover - the admin is always installed
        return "/admin/"


class AdminHostnameMiddleware:
    """Give the admin its own hostname, serve it at the root of it, and nowhere else.

    Two halves of one rule (DECISIONS D112):

    * On `ADMIN_HOSTNAME`, the request is resolved against `ADMIN_ROOT_URLCONF` —
      `config.urls_admin`, which mounts the admin at `/`. So the admin is
      `https://admin.champhub.fit/`, not `…/admin/`, and the API is not reachable on
      that hostname at all, because that URLconf does not contain it.
    * On every other hostname, `/admin*` answers 404. `deploy/Caddyfile` refuses it as
      well, and the duplication is deliberate: a reverse-proxy config is a file somebody
      edits to add a route, and the day that edit drops the refusal, the admin login
      form is back on the hostname every player's phone talks to with nothing to say so.

    404 and not 403, because a wrong hostname should not confirm that there is an admin
    to find.

    `ADMIN_HOSTNAME` is read from the settings module and deliberately *not* through
    `apps.core.utils.setting`: every other configurable rule can be overridden by a
    `PlatformSetting` row, and a typo in this one would 404 the admin — which is where
    somebody would go to correct the row. Deployment topology belongs in the
    environment. Unset (development, tests) means one hostname serves everything and the
    admin stays at `/admin/`.

    This must run before `CommonMiddleware`, which resolves the URL to decide whether to
    append a slash, and before anything that reverses a URL. It is also ahead of the
    session and the auth machinery, so a request for the admin on the wrong hostname
    costs no session lookup and no user query.
    """

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        expected = (getattr(settings, "ADMIN_HOSTNAME", "") or "").strip().lower()
        if expected:
            if self._host(request) == expected:
                # Django resets this per request (`reset_urlconf` on request_finished),
                # so it cannot leak into the next one on this thread.
                request.urlconf = settings.ADMIN_ROOT_URLCONF
            elif self._is_admin_path(request.path):
                raise Http404("The admin is not served on this hostname.")
        return self.get_response(request)

    @staticmethod
    def _is_admin_path(path: str) -> bool:
        prefix = admin_url_prefix()
        # `/admin` with no trailing slash reaches this before CommonMiddleware appends
        # one, and it is the same door.
        return path.startswith(prefix) or path == prefix.rstrip("/")

    @staticmethod
    def _host(request: HttpRequest) -> str:
        # Not `request.get_host().split(":")`: an IPv6 literal is `[::1]:8000`, and
        # Django already has the function that takes that apart. `get_host()` has also
        # validated the header against ALLOWED_HOSTS by now, so what arrives here is a
        # hostname this deployment serves — just possibly the wrong one of them.
        domain, _port = split_domain_port(request.get_host())
        return domain
