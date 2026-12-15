# Shanah Worship — Proposed Design System

Phase Zero proposal only. No production changes until Senior Pastor chooses a visual direction and approves implementation.

## Design principles

1. **Ministry first, chrome second** — compact worship shell; five primary destinations.
2. **Assignment before chat** — next service → preparation → rehearsal → Music shortcuts → compact team pulse.
3. **One visual language** — choir workspace and worship planner share the same shell tokens while keeping separate routes and authorization.
4. **Music hub** — Setlists, Recordings, and Rehearsal Room live under **Music** (not three bottom tabs).
5. **Search always available** — top-bar search on every workspace surface.
6. **No new ministry products** — redesign density and IA only.

## Two preview variants (choose one)

### A · Warm proposed (refined)

Porcelain / near-white page, forest-green primary actions, restrained brass accents. Less cream wash; primary CTAs are **not** gold-filled.

### B · Studio palette (new)

| Token | Hex | Role |
|-------|-----|------|
| Midnight navy | `#142238` | Dark page / hero / ink (light mode) |
| Studio charcoal | `#20252C` | Dark surfaces |
| Warm white | `#FAF9F6` | Light page / text on dark |
| White | `#FFFFFF` | Light cards |
| Muted brass | `#B49A68` | Accent (borders, labels — not filled buttons) |
| Slate gray | `#667085` | Muted text |
| Forest green | `#32634F` | Primary actions / focus |

## Shared tokens (both variants)

| Role | Approach |
|------|----------|
| Primary button | Forest green fill (not gold) |
| Accent | Brass for labels / optional outline — sparingly |
| Page | Near-white or navy; avoid heavy cream stacks |
| Cards | White / charcoal; single soft shadow; 10px radius |
| Headers | Compact (~52px + safe-area); no oversized dual chrome |

### Dark mode

Both variants define full dark tokens. Studio dark uses midnight navy page + charcoal surfaces + warm-white ink.

## Typography

| Role | Spec |
|------|------|
| Brand / titles | `font-display`, normal case, 1.05–1.45rem |
| Body | 0.875–0.95rem / 400 / 1.5 |
| Meta | 0.8125rem / muted |
| Eyebrow | 0.6875rem / 600 — sparingly |

## Navigation IA

**Bottom tabs (5):** Home · Music · Schedule · Connect · More

| Tab | Contains |
|-----|----------|
| Home | Assignment, checklist, rehearsal, Music shortcuts, team pulse, announcements |
| Music | Overview + Setlists + Recordings + Rehearsal Room (internal segs) |
| Schedule | Mine / Calendar / Availability |
| Connect | Full team conversation |
| More | Team, Academy, Resources, Suggestions, Planner entry (leaders) |

**Search:** top-bar control on all surfaces → centralized results.

**Planner:** linked from More / desktop side nav; same visual shell; routes and permissions unchanged.

## Accessibility

- Forest green on white / navy on warm white checked for AA body text; verify brass-on-soft fills before shipping.
- Touch targets ≥44×44; safe-area padding on top bar and bottom tabs.
- Visible `:focus-visible` rings using `--focus`.
- `prefers-reduced-motion` respected.

## Comparison previews

- Hub: `/worship-redesign-preview/`
- Warm dashboard: `/worship-redesign-preview/warm/01-dashboard.html`
- Studio dashboard: `/worship-redesign-preview/studio/01-dashboard.html`
