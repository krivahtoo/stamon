+++
title = "Status pages"
description = "Share the status and uptime of your services publicly."
weight = 3
+++

Under **Status Pages**, create a page with a title, an address (slug) and the
services to show, in order. Once **published**, anyone can open it without an
account at:

```
https://stamon.example.com/status/<slug>/
```

## What visitors see

- Each service's name, current status, 30-day uptime and a bar per day.
- Upcoming [maintenance](@/docs/features/maintenance-windows.md).

They never see URLs, hosts or settings, and paused services are left out.
Unpublished pages return *not found*.

## Custom domain

A page can also be served at the root of its own domain, such as
`https://status.example.com/`, while the dashboard stays on Stamon's domain.
The page keeps working at `/status/<slug>/` too.

1. Add a DNS record pointing the domain at the server running your reverse
   proxy, e.g. a `CNAME` from `status.example.com` to `stamon.example.com`.
2. Have the reverse proxy serve the domain over HTTPS and pass it to Stamon
   with the original `Host` header. See
   [serving a status page domain](@/docs/self-hosting/reverse-proxy.md#status-page-domains).
3. Edit the page and set **Custom domain** to `status.example.com`.

Each domain can belong to one page, and it can't be the domain you open Stamon
on. A status page domain only serves its page: the dashboard, sign-in, the rest
of the API and live updates aren't reachable through it. Requests for any other
host fall back to the normal app.
