# Shanah Worship — Current Design System

Extracted from source (`choir-premium.css`, shared app chrome) rather than guesswork. Authenticated computed-style capture is tracked in `MOBILE_AUDIT.md` (pending pastoral device confirmation where screenshots require signed-in choir membership).

## Two visual languages

| Surface | Style |
|---------|-------|
| Choir workspace (`.choir-group-home`) | Warm ivory / gold “premium choir” theme |
| `/worship` planner | Shared Shanah app tokens (`text-night-*`, `PageHeader`, porcelain home patterns) |

This split is a primary inconsistency: members bounce between beige-gold choir pages and cooler navy/night planner pages.

## Choir CSS variables (`.choir-group-home`)

| Token | Value | Role |
|-------|-------|------|
| `--choir-page` | `#faf7f1` | Page background (warm ivory) |
| `--choir-surface` | `#ffffff` | Cards |
| `--choir-surface-soft` | `#f5efe5` | Soft panels |
| `--choir-gold` | `#d6a64c` | Accent / active tabs |
| `--choir-gold-dark` | `#aa751d` | Emphasized links |
| `--choir-gold-soft` | `#f5e5c4` | Soft gold fills |
| `--choir-heading` | `#25202a` | Headings |
| `--choir-body` | `#49434a` | Body text |
| `--choir-muted` | `#817a7b` | Secondary text |
| `--choir-border` | `#eae2d7` | Borders |
| `--choir-hero-dark` | `#181322` | Dark hero |
| `--choir-success` | `#348567` | Success |

Many choir routes also hardcode `#FAF7F1` as page background outside the CSS variable system.

## Typography (declared)

| Element | Observed pattern |
|---------|------------------|
| Brand title | `clamp(0.95rem, 4.5vw, 1.25rem)`, weight 700, letter-spacing `0.08em`, uppercase-adjacent brand treatment |
| Section heading | `1rem` / 700 / `--choir-heading` |
| Section label | `11px` / 700 / `0.18em` tracking / uppercase / muted |
| Section tabs | `13px` / 700 |
| Body | inherits `--choir-body`; many `text-sm` / `text-base` Tailwind utilities mixed in |
| Font families | Shared app `font-display` for welcome/brand moments; body uses app sans stack |

**Issue:** Uppercase tracking labels + gold pills + emoji icon labels create visual noise vs planner pages that use quieter night/sand tokens.

## Spacing & layout

| Pattern | Value / behavior |
|---------|------------------|
| Page shell bleed | `.choir-page-shell` negative horizontal margin `-1rem` to cancel parent padding |
| Card radius | Commonly ~16–18px (`.choir-card`, `.choir-page-bleed`) |
| Header icon buttons | 44×44px circular touch targets (good) |
| Section tabs | `min-height: 40px`, horizontal scroll |
| Home chat area | Hard-capped at **320px** message scroll (`MESSAGE_AREA_MAX_HEIGHT_PX`) plus composer — still dominates above-the-fold on small phones |
| Dashboard vertical order | Header → tabs → welcome → pinned announcement → **team conversation** → quick actions → assignment → rehearsal → explore → announcements → **preparation checklist** → word for team |

## Navigation chrome

| Layer | Notes |
|-------|-------|
| Global app header | Campus, theme, text size, shop, sign-in — present on all app pages; can feel oversized above ministry content |
| `ChoirGroupHeader` | Local ministry header with brand + chat |
| `ChoirSectionTabs` / `GroupBandTab` | Secondary section strip |
| `ChoirQuickActions` + `ChoirExploreNav` | Duplicate paths to recordings/schedule/calendar in different visual languages (emoji vs tiles) |
| Global bottom / More nav | Shanah City primary tabs still available outside dedicated worship chrome |

## Icons & imagery

- Explore nav uses **emoji** (`🎙️`, `📅`, `✓`, `♫`, `📖`, `✦`, `★`) — inconsistent with SVG icon systems elsewhere.
- Hero / photography: choir brand assets under home gallery / choir constants (`choir-group-constants.ts`); repeated worship photography contributes to “gold + beige + photo” fatigue noted in pastoral screenshots.
- Planner components use separate iconography and card treatments.

## Light / dark

- Choir premium theme is **light-first** (ivory page). Dark mode relies largely on global app dark variables; choir tokens do not define a full dark palette, so dark mode on choir pages is incomplete / uneven.
- Planner pages inherit app light/dark more consistently.

## Accessibility findings (code-level)

| Issue | Evidence |
|-------|----------|
| Excessive gold contrast risks | Gold on ivory / gold active tabs — verify WCAG against heading text |
| Duplicate navigation | Quick actions + explore + section tabs + chat header paths |
| Chat bubble width | Shared `ChatMessageBubble` — long setlist pastes wrap in narrow bubbles |
| Checklist buried | Rendered after announcements and explore — high-friction for weekly prep |
| Sample content in production | Announcements fall back to sample when storage empty (`isSample`) |
| Default service title | Empty plan title → `"Sunday Service"` even on non-Sunday dates |

## Shadows / borders

- Soft borders via `--choir-border`.
- Cards use light ring/border patterns; gold emphasis on active controls.
- Exact shadow stacks vary between Tailwind utilities and choir CSS — another source of inconsistency with `/worship` panels.
