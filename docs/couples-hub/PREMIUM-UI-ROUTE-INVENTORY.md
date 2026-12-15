# Power Couples premium UI — route inventory

Design-only release. Tokens and shell apply through `.couples-hub-page` / `body[data-couples-hub]`. Physical iPhone acceptance remains open until the pastor confirms on a device.

## Root causes addressed

| Issue | Cause | Fix |
| --- | --- | --- |
| Content under status bar | Sticky headers shared the document scrollport with `viewport-fit: cover` | Fixed page headers with solid wine fill; page `padding-top` reserves the header band so content cannot enter the status-bar region |
| Missing side margins | `padding: 0 !important` on `.app-main:has(.couples-hub-page)` removed app gutters; Power Couples also used `-mx-4` on mobile | Full-bleed background only; content keeps `px-[var(--couples-page-padding)]` / `.couples-page-body`; removed Power Couples `-mx-4 -mt-4` |

## Design system (Couples only)

- Palette: deep wine `#42232E`, muted rose `#79515D`, antique gold ornament `#B49A72`, ivory `#F7F4EF`, porcelain `#FFFFFF`, text `#262124` / `#62565B`, border `#E5DFDA`; dark `#191619` / `#292226` / accent `#D5BFA0`
- Type: Figtree (UI) + Cormorant Garamond (editorial headings)
- Shell: fixed header, dock clearance, keyboard inset, refined dock selected state
- Components: `CouplesPageBody`, `CouplesPageHeader`, `CouplesActivityRow`, feature/shortcut tiles, section heading, buttons, empty/loading

## Routes

| Route | Prior problems | New treatment | Themes |
| --- | --- | --- | --- |
| Power Couples home (group overview) | Tall hero, emoji shortcuts, pastel tiles, Love Stories text link, Manage dominant | Editorial 16:10 hero, line-icon shortcuts, Love Stories feature card, Manage demoted | Light/dark |
| Our Marriage dashboard | Loose hero, plain activity list, heavy challenge block | Compact portrait card, activity rows, editorial challenge, section order preserved | Light/dark |
| `/couples/marriage/love-notes` (+ composer) | Sticky overlap risk | Shared shell tokens; composer keeps in-dialog header; dock hides via composer flag | Light/dark |
| `/couples/marriage/love-studio` | Pastel/gold weight | Wine/ivory tokens, Figtree chrome | Light/dark |
| `/couples/marriage/calendar` | Shared shell | Tokens + fixed header | Light/dark |
| `/couples/marriage/date-night` | Emoji accents | Tokens; sheet header scoped | Light/dark |
| `/couples/marriage/games` (+ overlay) | Pastel tiles | Neutral tiles; overlay header relative inside fixed layer | Light/dark |
| `/couples/marriage/daily` | Generic cards | Editorial challenge styling via tokens | Light/dark |
| `/couples/marriage/memories` | Edge padding risk | Page padding + fixed header | Light/dark |
| `/couples/marriage/goals` | Same | Shared shell | Light/dark |
| `/couples/marriage/check-in` | Same | Shared shell | Light/dark |
| `/couples/marriage/gratitude` | Status-bar / padding report | Fixed header + padded main | Light/dark |
| `/couples/marriage/prayer` | Same | Shared shell | Light/dark |
| `/couples/marriage/love-language` | Same | Shared shell | Light/dark |
| `/couples/marriage/devotionals` (+ library, reader) | Reader sheet | Page shell; reader sheet keeps local chrome | Light/dark |
| `/couples/marriage/academy` (+ course, lesson) | Unpublished courses | Tokens only; drafts stay unpublished | Light/dark |
| `/couples/marriage/intimacy` | Restricted landing | Landing-only; content stays restricted | Light/dark |
| `/couples/marriage/notifications` | Same | Shared shell | Light/dark |
| `/couples/community` (+ discussions, prayer, announcements) | Community tiles emoji | Line icons + porcelain tiles | Light/dark |
| `/couples/community/stories` (+ profile, edit) | Plain directory | Tokens; privacy/approval unchanged | Light/dark |
| Group manage / chat / resources | Group header sticky | Fixed wine group header | Light/dark |

## Functional regression checklist

- [ ] Shared portrait framing (fit/fill/custom, zoom, focal) unchanged
- [ ] Love Notes send / schedule
- [ ] Love Studio templates and sent cards
- [ ] Calendar events
- [ ] Game sessions
- [ ] Memories, journals, notification prefs, dashboard layout prefs
- [ ] Story approval + media authorization
- [ ] Dock Us / Notes / Calendar / Play / More destinations
- [ ] Full-screen editors hide dock; Save/Send reachable with keyboard
- [ ] Academy unpublished; Intimacy restricted

## Viewport matrix

375 · 390 · 393 · 430 · 768 · 1024 · 1440 — light and dark — scroll top/middle/bottom.

Browser emulation is not physical iPhone verification.
