"""The URLconf for the admin's own hostname: the admin at `/`, and nothing else.

`admin.champhub.fit` serves the admin from the root — `/`, `/login/`, `/turfs/turf/` —
rather than from `/admin/`, which on a hostname that exists only for the admin is a
word repeated twice.

This is a *second* URLconf and not a change to `config.urls`, because the admin has to
go on answering at `/admin/` where there is only one hostname: a developer's
`localhost:8000`, and any deployment that has not split the names apart. The hostname
decides which of the two a request is resolved against —
`apps.core.middleware.AdminHostnameMiddleware` sets `request.urlconf` (DECISIONS D112).

Everything else 404s here, and that falls out of the routing rather than being a rule
somebody has to maintain: there is no `/api/v1/` in this file, so the API is simply not
reachable on this hostname. The admin's own trailing catch-all answers the rest.

One sharp edge, if a legacy `/admin/*` → `/*` redirect is ever added: with the admin at
the root, `/admin/` is a *real* admin path — the app index for `django.contrib.admin`'s
own models (`LogEntry` is not registered, which is the only reason it is free today).
A redirect for that prefix would break `/admin/logentry/` the day somebody registers it.
"""

from __future__ import annotations

from django.contrib import admin
from django.urls import path

urlpatterns = [
    path("", admin.site.urls),
]
