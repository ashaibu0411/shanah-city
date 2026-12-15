# Shanah Worship — Implementation Plan

**Gate:** Senior Pastor approves design direction (previews + this plan). Do not merge redesign into production until then. Preserve Couples Hub work; leave PR #352 untouched.

## Prioritized roadmap

### P0 — Trust & clarity (low risk, high pastoral impact)

1. **Stop sample announcements in production feeds** — empty state only when store empty.  
2. **Plan title default** — stop forcing `"Sunday Service"` when title empty; derive from weekday/type or require title on publish. *Do not rewrite historical dates as a silent data fix without pastoral review.*  
3. **Home reorder** — assignment → checklist → rehearsal → compact team pulse → announcements → secondary explore.  
4. **Compact Team Connect preview** — reduce `MESSAGE_AREA_MAX_HEIGHT_PX`; long-message / setlist card treatment.

### P1 — Navigation & search

5. Dedicated worship shell (compact header + **five** tabs: Home · Music · Schedule · Connect · More).  
6. Music hub grouping Setlists + Recordings + Rehearsal; remove duplicate explore tiles.  
7. Centralized search API + UI (`SEARCH_FEASIBILITY.md`) in every top bar.  
8. Apply chosen palette (Warm **or** Studio) across choir + planner chrome; keep routes/auth separate.

### P2 — Visual system

9. Introduce `--worship-*` tokens; migrate choir pages off incomplete gold wash.  
10. Full dark palette for worship workspace.  
11. Replace emoji primary nav with SVG icons.  
12. Consistent subpage headers / empty / loading / error.

### P3 — Depth polish

13. Setlist & recording interface density pass.  
14. Schedule + availability visual alignment.  
15. Desktop workspace layout (side nav optional).  
16. Planner ↔ choir mental-model bridges (clear CTAs, not a merge of products).

## Suggested sequencing (engineering)

| Sprint | Scope | Risk |
|--------|-------|------|
| A | P0 items 1–4 | Low — behavior + layout order; feature-flag home if needed |
| B | P1 shell + search | Medium — new routes/API; permissions tests required |
| C | P2 tokens + dark | Medium — visual regression across choir routes |
| D | P3 polish | Low–medium |

## Testing requirements

- Member + leader permission matrices (`PERMISSIONS_AUDIT.md`).  
- Mobile matrix 320–430 + tablet/desktop; light/dark.  
- Empty / loading / error for home, search, setlists, recordings.  
- Regression: availability submit, plan publish visibility, recording play/upload.  
- No Couples Hub / PR #352 collisions — branch from current main; rebase carefully.

## Out of scope

- New ministry features (new products, AI search, Zoom productization).  
- Changing live service dates/titles as “cleanup” without pastoral approval.  
- Merging `/worship` planner into choir home as a single app in v1.

## Preview & approval path

1. HTML previews in `docs/shanah-worship-redesign/previews/` (this Phase Zero).  
2. Protected Vercel preview for phone review.  
3. Pastoral sign-off recorded in `TRACKER.md`.  
4. Implementation PRs (separate from Phase Zero audit PR).
