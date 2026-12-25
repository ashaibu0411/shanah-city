# 9. Component architecture

Proposed only. File names match the current church site so a later phase does not invent a second website.

## Keep separate

| Surface | Code today | Rule |
| --- | --- | --- |
| Public site | `src/app/church-site`, `website.css`, `ChurchSiteFrame`, `ChurchNavigation` | Editorial layout. Figtree and League Spartan. |
| Member app | `src/app/layout.tsx`, `AppShell`, `globals.css` | Inter, porcelain, navy, gold. PWA shell. |
| Admin | `src/app/admin`, finance, people, communications | Existing workspaces. No public-homepage restyle. |

`shanahcity.org` rewrites public paths to `/church-site`. `shanah-city.vercel.app` is the installed app. Do not add a cross-host redirect. That broke the installed app once and was removed.

## Public components to refine later

| Component | Responsibility | Data |
| --- | --- | --- |
| `ChurchNavigation` | Sticky bar, Giving, mobile dialog | Static links already in the component |
| Home hero | Photograph, H1, three actions | Existing `churchPhotos.welcome` |
| Location band | One Aurora time and address | `site.serviceTimes`, `site.address` |
| Event band | Upcoming rows, optional single-campus filter only if the list is long | `getEvents` |
| Story band | One photograph and a short paragraph | Existing about copy |
| Sermon band | Latest message title and a real Watch link | Sermon source already behind `/messages` and `/watch` |
| Resource row | Ministries, give, app, devotions, contact | Static, as today |
| Footer | Four groups | Static |

Age-band ministries, a public leadership track, and a chat widget are not in this architecture. They can be added only after a pastor names the ministries and the copy.

## What a later phase must not touch

- Auth cookies and sign-in.
- Anedot, Stripe, payouts, and giving records.
- Certificate PDF layout.
- WhatsApp, SMS, and consent.
- People directory and merges.
- Service worker navigation caching. It does not cache documents today; leave that.

## Preview boundary

`homepage-preview.html` is a static file in this docs folder. It is not imported by Next.js. Approving it does not deploy it.
