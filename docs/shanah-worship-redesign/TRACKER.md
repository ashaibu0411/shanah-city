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
| **C** | Search + Studio subpages | **Merged** PR #397 → `37357e0b` · prod `dpl_B5Szf1bF9XKnTxTqokVcuySGFHUi` |
| **D** | Verification, staging cleanup, guards, deploy | **Merged** PR #398 → `17e7c201` · prod `dpl_DKUF52Di2Twhb2fbS2tji98dVpEM` |
| **E** | Team Readiness & Weekly Preparation system | **Merged** PR #400 → `56bb1c1a` · prod `dpl_BPSUMV5452haaAYag81mYbzjANTr` |

## Merged PRs & deployment IDs

| Sprint | PR | Merge commit | Production deployment | Notes |
|--------|----|--------------|----------------------|-------|
| A | [#395](https://github.com/ashaibu0411/shanah-city/pull/395) | `2a198129` | `dpl_2AC27L5nGVGpCRRLUJ8JcZcc2g8F` | Independently verified Ready |
| B | [#396](https://github.com/ashaibu0411/shanah-city/pull/396) | `3b90f4eb` | `dpl_95Vkk9pFE2FReueGkhu5S5jvwwGm` | Independently verified Ready; all three Sprint B CI workflows green |
| C | [#397](https://github.com/ashaibu0411/shanah-city/pull/397) | `37357e0b` | `dpl_B5Szf1bF9XKnTxTqokVcuySGFHUi` | Staging preview OOM flake once; prod Ready |
| D | [#398](https://github.com/ashaibu0411/shanah-city/pull/398) | `17e7c201` | `dpl_DKUF52Di2Twhb2fbS2tji98dVpEM` | CI green (Build preflight, Ask Shepherd, Theme); staging preview Ready; prod Ready on `shanahcity.org` |
| E | [#400](https://github.com/ashaibu0411/shanah-city/pull/400) | `56bb1c1a` | `dpl_BPSUMV5452haaAYag81mYbzjANTr` | Extends existing `ChoirPreparationChecklist`; migration `20261216010000_choir_team_readiness`; CI green; prod Ready |

Prod recovery snapshot (pre-A): `snap-polished-morning-autwl84h`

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
| Staging main preview build | Failed once on OOM flake; production Ready independently verified |
| CI workflows | All three Sprint B workflows successful |

## Sprint C checklist

| Item | Status |
|------|--------|
| Permission-scoped search + first-character match | Done — `/api/groups/choir-search` + Search UI |
| Studio tokens across choir surfaces; forest primary fills | Done |
| Hide legacy duplicate headers inside Studio shell | Done |
| Wrap academy / team / availability / calendar / resources / events / suggestions / studio / announcements | Done |
| Light + dark Studio tokens | Done (`html.dark .choir-group-home`) |
| Merged | PR #397 → `37357e0b` |
| Production deploy | `dpl_B5Szf1bF9XKnTxTqokVcuySGFHUi` Ready |

## Sprint D checklist

| Item | Status |
|------|--------|
| Staging Sunday plan date corrected to `2026-12-20` | Done (Neon soft-flower verified) |
| `PastoralRoleSlot.senior_pastor` cleared of missing/QA user | Done (`userId` null on staging) |
| QA worship sessions revoked | Done (0 `qa-worship*` sessions) |
| Shared `assertStagingDatabaseUrl` guard | Done — `scripts/lib/assert-staging-database.ts` |
| Wire guards into worship/QA provision + mint scripts | Done |
| Cleanup script | `scripts/_staging-worship-qa-cleanup.ts` |
| Eliminate remaining `#d6a64c` gold-wash CTA | Done — assignment card uses `--choir-primary` |
| Auth separation regression (tabs vs `/worship` planner) | Automated in `worship-studio-sprint-d.test.ts` |
| Client Link nav for audio continuity | Asserted in Sprint D test (shell uses `next/link`) |
| Merged / deploy | PR #398 → `17e7c201` / `dpl_DKUF52Di2Twhb2fbS2tji98dVpEM` |
| Tracker updated with PRs / dpl IDs / physical tests | This file |

## Sprint E — Team Readiness & Preparation

| Item | Status |
|------|--------|
| Extend `ChoirPreparationChecklist` (assistance fields) | Done — migration `20261216010000_choir_team_readiness` |
| Member checklist: task links, assistance, status labels | Done — `ChoirPreparationChecklist` |
| Statuses: not responded / not started / in progress / fully prepared / needs assistance | Done — `choir-preparation-status.ts` |
| Availability separate from readiness % | Done — unavailable excluded from denominator |
| Leadership Team Readiness Overview | Done — Leader Studio → Team tab + `/api/groups/choir-team-readiness` |
| Remind pending / individual follow-up | Done — push only; daily manual dedupe key |
| Notification automation (publish, 48/24/3h, leadership summary) | Done — hourly `/api/cron/worship-reminders`; America/Denver offsets; delivery dedupe table |
| No SMS/WhatsApp expansion | Done |
| Couples Hub / PR #352 | Untouched |
| Physical iPhone acceptance | Pending Senior Pastor |
| Merged / deploy | PR #400 → `56bb1c1a` / `dpl_BPSUMV5452haaAYag81mYbzjANTr` |

### Notification activation
- Cron path: `/api/cron/worship-reminders` (hourly at :15)
- Channels: existing push (`sendPushToUsersWithPushEnabled`) only
- Deduped via `ChoirPreparationReminderDelivery`
- Settings defaults enabled; leader settings API `save_settings` available
- Dev/test: do not send real bulk notifications; use isolated accounts / simulated delivery

## Physical device tests (outstanding — not blocking deploy)

| Test | Status | Notes |
|------|--------|-------|
| iPhone Team Connect + audio seek across tab navigation | Outstanding | Confirm playback survives Home ↔ Music ↔ Schedule tab Links |
| Android dark mode + safe-area | Outstanding | Status bar / home indicator insets on Studio shell |
| Native recording upload on device | Outstanding | Capacitor mic → rehearsal upload |
| Audio continues during supported in-shell navigation | Outstanding | Automated guard: shell uses client `Link`; confirm on device |
| Search first-character results on device keyboard | Outstanding | Member vs leader scoped hits |
| Team Readiness on device (member checklist + leader overview) | Outstanding | Senior Pastor physical acceptance |

## Preview / Phase Zero references

- Comparison hub: `/worship-redesign-preview/`
- Authenticated audit: `AUTHENTICATED_AUDIT.md`
- Search feasibility: `SEARCH_FEASIBILITY.md`
