# Shanah Worship — Proposed Design System

Phase Zero proposal only. Aligns with `shanah-design-system` (porcelain / warm church aesthetic) while giving Worship a dedicated workspace shell. No production changes until Senior Pastor approval.

## Design principles

1. **Ministry first, chrome second** — one worship shell; collapse redundant global + emoji explore duplication.
2. **Assignment before chat** — home hierarchy: next service → prep → rehearsal → compact team pulse → deeper tools.
3. **One visual language** — retire dual ivory-gold choir vs night planner clash for member-facing choir pages; planner tools can keep denser admin patterns.
4. **Authentic imagery** — use existing Shanah Worship photography sparingly (one hero moment, not every card).
5. **No new ministry products** — redesign navigation and density; preserve working features.

## Refined color palette

Stay warm and church-authentic; reduce “gold wash.”

| Token | Light | Dark | Role |
|-------|-------|------|------|
| `--worship-page` | `#F7F4EF` | `#14121A` | Page |
| `--worship-surface` | `#FFFFFF` | `#1E1B24` | Cards / panels |
| `--worship-surface-soft` | `#EFEBE3` | `#25222C` | Soft wells |
| `--worship-ink` | `#1F1A22` | `#F3EEE6` | Headings |
| `--worship-body` | `#4A4450` | `#C9C2B8` | Body |
| `--worship-muted` | `#7A7380` | `#9A928A` | Secondary |
| `--worship-border` | `#E3DCD2` | `#332F3A` | Borders |
| `--worship-accent` | `#8B6914` | `#D4B45A` | Accent (deeper gold, less candy) |
| `--worship-accent-soft` | `#F0E6CF` | `#3A3420` | Soft accent fill |
| `--worship-focus` | `#2F6B5A` | `#5CB89A` | Focus / success / links alt |
| `--worship-danger` | `#A33B3B` | `#E07A7A` | Errors |

Avoid purple gradients, glow, oversized radii, and beige-on-beige stacked cards.

## Typography

| Role | Spec |
|------|------|
| Brand (workspace) | `font-display`, 1.125–1.5rem, weight 700, normal case (not all-caps tracking) |
| Page title | `font-display`, 1.5–1.75rem / 700 / tight |
| Section title | 1.05rem / 700 |
| Eyebrow | 0.6875rem / 600 / 0.06em tracking / muted — use sparingly |
| Body | 0.9375–1rem / 400 / 1.5 |
| Meta | 0.8125rem / 500 / muted |

One type scale across dashboard and subpages. Drop emoji-as-icon labels in primary nav.

## Spacing & chrome

| Element | Proposal |
|---------|----------|
| Worship top bar | Compact: back/campus affordance + title + search + overflow (≈52–56px + safe-area) |
| Section nav | Horizontal icon+label tabs, 44px min height, single row |
| Page padding | 16px mobile / 24px tablet+; max content width ~720px for reading, ~1100px for desktop workspace |
| Card radius | 12px (tighter than current 16–18) |
| Shadows | Single soft rest shadow; no stacked glow |
| Home chat preview | Max ~140–160px message area **or** 3-message stack; “Open Team Connect” |
| Checklist | Directly under next assignment |

## Components to preserve / refine

| Keep | Refine |
|------|--------|
| Assignment cards, availability flows, rehearsal room, recordings player, academy content models, planner CRUD | Home order, search, icon system, announcement empty state, title defaults, subpage header consistency |

## Iconography

Single SVG set (existing Lucide / app icons). Map former emoji explore items to icons. Photography: one approved hero on dashboard; elsewhere use tonal surfaces.

## Navigation IA (proposed)

Primary tabs: **Home · Setlists · Practice · Schedule · Connect · More**

- Practice → Rehearsal Room + Recordings (unified).  
- Schedule → My schedule + Calendar + Availability.  
- More → Team, Academy, Resources, Suggestions, Studio (leaders), Planner.

Sticky **Search** opens centralized results (`SEARCH_FEASIBILITY.md`).

## Light / dark

Define full `--worship-*` dark tokens (above). Do not rely on incomplete fallthrough from ivory-only choir vars.

## Accessibility

- Accent text on soft fills must meet WCAG AA.  
- Touch targets ≥44×44.  
- Visible focus rings using `--worship-focus`.  
- `prefers-reduced-motion` for any shell transitions.
