# Shanah Worship Studio — Tracker

Constraint: Preserve Couples Hub; leave PR #352 untouched. No production synthetic data. Separate implementation PRs from main. Phase Zero baseline: PR #394 + `docs/shanah-worship-redesign/`.

## Pastoral approval

| Date | Reviewer | Decision | Notes |
|------|----------|----------|-------|
| 2026-03-15 | Senior Pastor | **Studio** approved for production | Implementation go-ahead; no further design gate |

## Sprint status

| Sprint | Scope | Status |
|--------|-------|--------|
| Phase Zero | Audit, previews, populated auth | Done (PR #394 draft) |
| **A** | Trust & usability | **Merged** PR #395 → `2a198129` · prod `dpl_2AC27L5nGVGpCRRLUJ8JcZcc2g8F` |
| **B** | Studio shell + 5-tab nav + Music hub | **Merged** PR #396 → `3b90f4eb` · prod `dpl_95Vkk9pFE2FReueGkhu5S5jvwwGm` |
| **C** | Search + Studio subpages | In progress — this branch |
| D | Verification, staging cleanup, deploy | Pending |

## Sprint A checklist

| Item | Status |
|------|--------|
| Sample announcements removed; Postgres durability | Done |
| Title defaults / checklist IDs / home reorder | Done |
| Prod recovery snapshot | `snap-polished-morning-autwl84h` |
| Migration | Applied prod + staging (empty table, no samples) |
| Merged / deploy | `2a198129` / `dpl_2AC27L5nGVGpCRRLUJ8JcZcc2g8F` |

## Sprint B checklist

| Item | Status |
|------|--------|
| Studio shell + dark tokens + safe-area header | Done |
| Tabs Home · Music · Schedule · Connect · More | Done |
| Music / More hubs; wrap core routes | Done |
| Planner stays off primary tabs (leaders-only under More → `/worship`) | Verified |
| Merged / deploy | `3b90f4eb` / `dpl_95Vkk9pFE2FReueGkhu5S5jvwwGm` |
| Staging main preview build | Failed once (`dpl_8n3FtEYEuPiyki3eJ1A8kW74oWwi`); production Ready independently verified |

## Sprint C checklist

| Item | Status |
|------|--------|
| Permission-scoped search + first-character match | Done — `/api/groups/choir-search` + Search UI |
| Studio tokens across choir surfaces; forest primary fills | Done |
| Hide legacy duplicate headers inside Studio shell | Done |
| Wrap academy / team / availability / calendar / resources / events / suggestions / studio / announcements | Done |
| Light + dark Studio tokens | Done (`html.dark .choir-group-home`) |

## Physical device tests (outstanding — not blocking deploy)

| Test | Status | Notes |
|------|--------|-------|
| iPhone Team Connect + audio seek across tab navigation | Outstanding | Sprint D tracker |
| Android dark mode + safe-area | Outstanding | Sprint D |
| Native recording upload on device | Outstanding | Sprint D |
| Audio continues during supported in-shell navigation | Outstanding | Client Link nav; confirm on device |

## Preview / Phase Zero references

- Comparison hub: `/worship-redesign-preview/`
- Authenticated audit: `AUTHENTICATED_AUDIT.md`
- Search feasibility: `SEARCH_FEASIBILITY.md`
