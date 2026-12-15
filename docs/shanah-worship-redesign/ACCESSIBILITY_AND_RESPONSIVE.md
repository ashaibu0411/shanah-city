# Shanah Worship Phase Zero — Accessibility & Responsive Notes

Applies to the **preview variants** (`warm` / `studio`). Production pages unchanged.

## Contrast (design tokens)

| Pair | Approx ratio intent | Notes |
|------|---------------------|-------|
| Forest green `#32634F` on white | AA for large / UI buttons | Primary CTAs |
| Midnight navy `#142238` on warm white `#FAF9F6` | AA+ for body/headings | Studio light ink |
| Warm white on midnight navy | AA+ | Studio dark / hero |
| Slate `#667085` on white / `#FAF9F6` | Borderline AA for small text | Use for meta ≥0.8125rem; avoid brass-on-cream for body |
| Muted brass `#B49A68` on soft fills | Labels only | Not primary body text |

Dark modes use lighter green (`#3F7A62` / `#4A8F74`) and warm-white ink on charcoal/navy.

## Focus & motion

- `:focus-visible` outline 2px `--focus` (forest green family).
- Bottom tabs and icon buttons ≥44×44.
- `prefers-reduced-motion: reduce` disables transitions in preview CSS.

## Safe areas

- Top bar: `padding-top: env(safe-area-inset-top)`.
- Bottom nav: `padding-bottom: env(safe-area-inset-bottom)`.
- Body reserves tab height + safe-area.

## Responsive matrix (previews)

Verify both variants at 320 / 375 / 390 / 393 / 430 / 768 / 1024 / 1440:

- Five-tab labels remain legible at 320 (short labels: Home Music Schedule Connect More).
- Music internal segs wrap without horizontal page scroll.
- Desktop shell (≥1100 preview) uses side nav; bottom tabs hidden.

## Authenticated production/staging audit

Outstanding captures of **live** choir pages (member + leader) remain gated on authorized choir test sessions. Synthetic follow-up QA cookies are not a substitute for worship membership. Document status in `TRACKER.md` and `AUTHENTICATED_AUDIT.md`.
