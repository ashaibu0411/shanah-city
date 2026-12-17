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
| **E** | Team Readiness & Weekly Preparation system | **Merged** PR #400 + #402 → `f6fa9afd` · prod `dpl_7c7BGabg9g7JPWiPhovB5hFdNkPZ` |
| **F** | Notification controls, delivery verification & operational completion | **Closed** PR #404 + #406 → `5af756f9` · prod `dpl_DY7qct1hjpkUE1oMoFkCgkZntBJL` · automation **not activated** |
| **F+** | Planner member integration (empty `plan.team`) | PR [#408](https://github.com/ashaibu0411/shanah-city/pull/408) — parallel; not visual |
| **V** | Visual redesign correction (Pastor: still looks the same) | **In progress** — `feature/shanah-worship-visual-redesign-correction` |

## Merged PRs & deployment IDs

| Sprint | PR | Merge commit | Production deployment | Notes |
|--------|----|--------------|----------------------|-------|
| A | [#395](https://github.com/ashaibu0411/shanah-city/pull/395) | `2a198129` | `dpl_2AC27L5nGVGpCRRLUJ8JcZcc2g8F` | Independently verified Ready |
| B | [#396](https://github.com/ashaibu0411/shanah-city/pull/396) | `3b90f4eb` | `dpl_95Vkk9pFE2FReueGkhu5S5jvwwGm` | Independently verified Ready; all three Sprint B CI workflows green |
| C | [#397](https://github.com/ashaibu0411/shanah-city/pull/397) | `37357e0b` | `dpl_B5Szf1bF9XKnTxTqokVcuySGFHUi` | Staging preview OOM flake once; prod Ready |
| D | [#398](https://github.com/ashaibu0411/shanah-city/pull/398) | `17e7c201` | `dpl_DKUF52Di2Twhb2fbS2tji98dVpEM` | CI green (Build preflight, Ask Shepherd, Theme); staging preview Ready; prod Ready on `shanahcity.org` |
| E | [#400](https://github.com/ashaibu0411/shanah-city/pull/400) | `56bb1c1a` | `dpl_BPSUMV5452haaAYag81mYbzjANTr` | Foundation readiness + checklist |
| E2 | [#402](https://github.com/ashaibu0411/shanah-city/pull/402) | `f6fa9afd` | `dpl_7c7BGabg9g7JPWiPhovB5hFdNkPZ` | Dedicated page, settings UI, automation OFF by default; snapshot `snap-lively-breeze-augha32c` |
| F | [#404](https://github.com/ashaibu0411/shanah-city/pull/404) | `785e570c` | `dpl_5sHhVsRmCyxN23v4xrJEHhmHghde` | Preparation Reminders controls; `*/15` cron; automation OFF; 0 readiness deliveries |
| F hotfix | [#406](https://github.com/ashaibu0411/shanah-city/pull/406) | `5af756f9` | `dpl_DY7qct1hjpkUE1oMoFkCgkZntBJL` | Quiet-hour catch-up; snapshot `snap-flat-mud-aunkumxu`; automation still OFF |

Prod recovery snapshots: pre-A `snap-polished-morning-autwl84h` · pre-E2 polish `snap-lively-breeze-augha32c`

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
| Member checklist: task links, assistance, status labels | Done — `ChoirPreparationChecklist` + homepage `#weekly-preparation` |
| Statuses: not responded / not started / in progress / fully prepared / needs assistance | Done — `choir-preparation-status.ts` |
| Availability separate from readiness % | Done — unavailable excluded from denominator |
| Dedicated Team Readiness page | Done — `/groups/group-choir/team-readiness` (Studio shell) |
| Photos + vocal/instrument filters + first-char search | Done |
| Senior Pastor / admin oversight | Done — `assertCanViewTeamReadiness` (worship leaders, admin group, senior pastor slot) |
| Prominent home placements | Done — My Preparation near top; Team Readiness card for leaders |
| Remind pending / individual follow-up | Done — push only; manual daily dedupe key (works while automation off) |
| Notification settings UI (timing, preview, history, enable) | Done — Team Readiness → Notification settings |
| Notification automation schedule | Implemented — **disabled by default** until explicit leader enable |
| Reschedule/cancel handling | Done — rehearsal slot fingerprint in reminder kinds; no rehearsal → no auto remind |
| No SMS/WhatsApp expansion | Done |
| Couples Hub / PR #352 | Untouched |
| Pre-migration prod snapshot (E2) | `snap-lively-breeze-augha32c` |
| Physical iPhone acceptance | Pending Senior Pastor |
| Merged / deploy (E foundation) | PR #400 → `56bb1c1a` / `dpl_BPSUMV5452haaAYag81mYbzjANTr` |
| E2 polish merge / deploy | PR #402 → `f6fa9afd` / `dpl_7c7BGabg9g7JPWiPhovB5hFdNkPZ` |

### Notification activation
- Cron path: `/api/cron/worship-reminders` (`*/15 * * * *`)
- Channels: existing push (`sendPushToUsers`, topic `worship`) only
- Deduped via `ChoirPreparationReminderDelivery`; overlap lease via `ChoirPreparationSchedulerLease`
- Quiet hours: 9pm–8am America/Denver (automated only; no claim while quiet)
- **Defaults / current prod lock: `enabled=false`, `onPublish=false`** (migrations `…20000…` + Sprint F `…30000…`)
- Leaders enable via Team Readiness → Preparation Reminders after pastoral activation approval
- Manual remind/follow-up remain available for targeted testing with isolated accounts
- Do not send real bulk notifications during testing

## Sprint F — Notification controls & operational completion

| Item | Status |
|------|--------|
| Prod audit: automation + deliveries | Done — 0 readiness deliveries; automation locked off (`sprint-f-audit`) |
| Temporarily disable readiness automation only | Done — migration keeps `enabled`/`onPublish` false; other ministry workflows untouched |
| Preparation Reminders settings UI | Done — master + individual switches, offsets, publish, leadership timing, recipient preview, message preview, history, scheduler status, save + restore defaults |
| Cron precision | Done — `*/15` schedule, ~20m window, lease, quiet hours, cancel/reschedule fingerprint |
| Quiet-hour catch-up (genuine defect) | **Merged** PR #406 — deferred offsets remain due for up to 11h after quiet without prior claim |
| Leadership summary (counts only, live overview deep link) | Done — no member names / assistance in push body |
| Preparation Reminders settings + leadership ACL | Done — page + API gated by `assertCanViewTeamReadiness` (worship leaders, admins, senior pastor) |
| Automated verification | Done — `npm run test:choir:team-readiness` |
| Couples Hub / PR #352 | Untouched |
| Recovery snapshot | `snap-flat-mud-aunkumxu` (`pre-sprint-f-closeout-20261216`, 2026-12-16T00:57:18Z) on `br-shy-math-aujxfhs0` |
| Migration | `20261216030000_choir_readiness_sprint_f` applied prod 2026-12-16T00:26:58Z |
| Merged / deploy | PR #404 → `785e570c` / `dpl_5sHhVsRmCyxN23v4xrJEHhmHghde`; hotfix PR #406 → `5af756f9` / `dpl_DY7qct1hjpkUE1oMoFkCgkZntBJL` Ready |
| Notification activation | **Not activated** — awaiting Senior Pastor controlled real-device approval |
| Controlled real-device push test | Prepared — Senior Pastor slot assigned (`user-178…`); **do not send** until authorization |
| Simulated delivery verification | Done — `scripts/choir-readiness-sprint-f-verify.test.ts` |

### Production verification (2026-12-16, Neon `red-surf-98807264`)

| Check | Result |
|-------|--------|
| Automation enabled | **false** (`updatedBy=sprint-f-audit`, `onPublish=false`) — rechecked after #404 and #406 |
| Readiness deliveries | **0** before corrective migration and **0** after Sprint F + hotfix |
| Migrations applied | `…010000…`, `…020000…automation_off`, `…030000…sprint_f` all applied |
| Persisted settings | offsets `[48,24,3]`; per-offset switches true; leadership summary on @ 2h |
| Scheduler + lease | `*/15` live; `lastSchedulerAt` advancing with `enabled:false` / 0 sent; lease row present and released after ticks |
| Quiet hours | Skip without claim during 21–08 Denver; catch-up (#406) keeps deferred reminders due ≤11h while rehearsal ahead |
| Prefs / dedupe / deep links | Simulated OK (worship pref, slot fingerprint, live Team Readiness URL) |
| Settings ACL | Leaders-only (`assertCanViewTeamReadiness`) for overview + Preparation Reminders save/preview |
| Leadership dashboard data | Logic OK; **ops finding:** published `WorshipServicePlan.team` empty (schedule has name-only assignments) — 0 assigned until planner team userIds populated |
| Bulk / auto enable | **Not done** (explicit) |
| Recovery snapshot | `snap-flat-mud-aunkumxu` (`pre-sprint-f-closeout-20261216`) |

### Activation vs deployment readiness
- **Deployment readiness:** **Ready** — PR #406 / `dpl_DY7qct1hjpkUE1oMoFkCgkZntBJL` (includes #404) with automation OFF.
- **Activation readiness:** **not ready** — blocked until (1) Senior Pastor authorizes a controlled single-device push, (2) planner team userIds are populated for the target rehearsal, (3) leaders explicitly enable Preparation Reminders.

## Physical device tests (outstanding — not blocking deploy)

| Test | Status | Notes |
|------|--------|-------|
| iPhone Team Connect + audio seek across tab navigation | Outstanding | Confirm playback survives Home ↔ Music ↔ Schedule tab Links |
| Android dark mode + safe-area | Outstanding | Status bar / home indicator insets on Studio shell |
| Native recording upload on device | Outstanding | Capacitor mic → rehearsal upload |
| Audio continues during supported in-shell navigation | Outstanding | Automated guard: shell uses client `Link`; confirm on device |
| Search first-character results on device keyboard | Outstanding | Member vs leader scoped hits |
| Team Readiness on device (member checklist + leader overview) | Outstanding | Senior Pastor physical acceptance |
| Preparation Reminders settings on phone | Outstanding | Master switch stays OFF; confirm UI + save |
| Controlled Senior Pastor push (single device) | Outstanding | Pending authorization — no bulk |
| Leadership summary deep link opens live overview | Outstanding | After controlled test authorization |
| Planner team populated for next rehearsal | Outstanding | Ops: empty `WorshipServicePlan.team` blocks real eligibility |

## Functional vs visual acceptance

| Track | Status | Notes |
|-------|--------|-------|
| Functional (A–F) | Deployed | Automation OFF; planner integration PR #408 separate |
| Visual redesign | **Not accepted** | Senior Pastor (2026-12-15): live choir page still looks the same |
| Couples Hub | Paused | Do not resume until visual correction is on production for Pastor review |

### Visual root cause (investigated)

1. **Global mobile chrome buried Studio** — `MobileAppHeader` + `MobileNav` (Home/Devotions/Media/More, z-55) remained on `/groups/group-choir` while Studio tabs sat at z-40 underneath. Couples Hub already hid chrome via `couplesUsesDedicatedMobileChrome`; Worship did not.
2. **Homepage composition retained legacy group home** — “Welcome to Shanah Worship”, assignment card, music list, oversized Team conversation + composer. Shell/nav/tokens changed; first-viewport composition did not match approved Studio target.
3. **Not a feature-flag or SW-only issue** — authenticated members already hit `ChoirGroupDashboard` + `WorshipStudioShell` on overview; the redesign was incomplete, not unshipped.

### Visual correction sprint V

| Item | Status |
|------|--------|
| Hide global mobile chrome on Worship routes | Done — `worshipUsesDedicatedMobileChrome` |
| Rebuild homepage order (search → hero → next → prep → music → tools → readiness → connect → announcements → word) | Done |
| Compact Team Connect preview (no composer) | Done |
| Navy Studio bottom nav + prominent search field | Done |
| Music / More hub density polish | Done |
| Senior Pastor visual acceptance | **Pending** — do not mark accepted until confirmed |
| Couples Hub / PR #352 | Untouched |

### Visual correction verification for PR #409

- The dedicated Studio runs under `/groups/group-choir`. Standalone planner pages at `/worship` and `/worship/service` retain their app navigation. Restricted and training-pending visitors have a Groups exit.
- Home compares service and rehearsal times independently of the member's preparation plan. Restored team and schedule management. Recording actions use the same permission checks as the server.
- Authenticated browser QA uses the current Prisma schema in disposable local PostgreSQL with synthetic staging fixtures. Shared staging returned an authentication error for missing columns. No shared schema changes were made.
- Baseline from `f84d5d9a` and corrected build use the same QA accounts. The original signed-out captures are excluded from acceptance evidence.
- [Member before](visual-v/qa-before-member-390.png) and [after](visual-v/qa-after-member-390.png), [leader before](visual-v/qa-before-leader-390.png) and [after](visual-v/qa-after-leader-390.png). The baseline shows the development issue indicator. After screenshots use the production build.
- Production build and 19 Worship/choir regression scripts passed. Browser checks cover role access, checklist persistence, assistance, global navigation restoration, event order, and playback across Home, Music and Schedule with a synthetic audio track.
- Chromium covered 25 authorized route and role combinations at 375, 390, 430 and 1280 px in light and dark themes. Checked horizontal overflow, fixed tabs and Connect composer position. Simulated 44 px top and 34 px bottom safe insets on Home.
- Preparation automation and publish reminders verified off with zero deliveries before release. Physical-device and Senior Pastor acceptance remain open.
- Phone review after deployment at https://shanahcity.org/groups/group-choir

## Worship cycle close-out

**Do not close Worship or resume Couples Hub** until the Senior Pastor confirms the visual redesign on a physical device after production deploy of sprint V. Functional A–F remain deployed with automation locked off. PR #352 remains untouched.

## Preview / Phase Zero references

- Comparison hub: `/worship-redesign-preview/`
- Authenticated audit: `AUTHENTICATED_AUDIT.md`
- Search feasibility: `SEARCH_FEASIBILITY.md`

## Sprint G2 — My Worship Notes

| Gate | Status | Evidence / notes |
|------|--------|------------------|
| G1 banner and Studio tab correction | Deployed | PR #411 merged; production deployment `dpl_EphTqXsCJFYVA6uNfJ5RB4XFrHqU` independently confirmed Ready. |
| Notes implementation | Implemented on `feature/worship-sprint-g-notes-g2` | Private notebook, autosave/version conflicts, explicit sharing and revocation, stable song context, private voice attachments, contextual Studio entry points. |
| Isolated QA migration | Passed | Existing local QA at `127.0.0.1:55489/shanah_worship_sprint_g_qa`; migration was already applied. Schema-only Neon branch `br-raspy-cherry-au68291m` contained no copied member rows. Soft-flower staging remained unchanged. |
| Authenticated functionality and privacy | Passed | Edge with synthetic sessions: autosave and cross-session persistence, stale-write conflict, two-setlist song context, member/leader/admin/pastor/non-Worship isolation, explicit share/recipient playback/revocation, audio upload/playback ACL, and pin/favorite/archive/restore content preservation. |
| Responsive editor | Passed in browser viewport checks | 390/768/1280 px, light/dark; reduced keyboard viewport. Fixed flex shrinking that collapsed the formatting toolbar. Actual iOS/Android keyboard behavior remains a physical check. Captures: `test-results/worship/g2-notes-390-{light,dark}.png`, `g2-notes-768-{light,dark}.png`, `g2-notes-1280-{light,dark}.png`, `g2-notes-keyboard-simulated-390.png` (local ignored artifacts). |
| Regression and production build | Passed locally | Notes service regression; Worship Studio sprint C, recording access and G1 image framing; TypeScript; `node test-results/worship/run.cjs build`. |
| Current-schema staging migration | Verified | Expiring schema-only branch `br-raspy-cherry-au68291m` from production main (`parent-schema`, no member rows). Seeded only the 197 applied migration ledger metadata rows, then Prisma applied `20261216000100_personal_worship_notes` (198 total); note table has 0 rows. Soft-flower staging remains unchanged at 140 applied migrations. |
| Rollback compatibility | Verified on schema-only branch | Confirmed the migration adds only its own table/indexes; simulated rollback by dropping the empty table and removing its test-branch migration ledger row, then `prisma migrate deploy` reapplied it successfully. Production rollback should revert application code and retain the additive table to preserve any member notes. |
| Production recovery snapshot / migration | Applied | Manual snapshot `snap-holy-brook-auaj105b` (`pre-worship-personal-notes-20261216`) on production main, then migration `20261216000100_personal_worship_notes`; production records 198 applied migrations and 0 note rows at release. |
| PR / CI / production deployment | Deployed | PR #412 merged as `eab94d637b7668e0466c4f9112b1d3cd483b5aa0`; required CI passed. Vercel production deployment `dpl_HZEkbEZ13AyGW41x64Xrsu95b3pk` is Ready on `main`. Anonymous live `/groups/group-choir/notes` returned HTTP 200; authenticated production member testing was not performed. |
| Physical phone acceptance | iPhone passed (6/6), 2026-12-16 | Senior Pastor confirmed production banner full head, note creation, persistence after reopening, voice recording upload/playback, keyboard and toolbar without overlap, and private notes unless explicitly shared. Android and unrelated A–F device checks remain outstanding. |

Preparation automation remains disabled. Shift Your Evening schedule is unchanged. Couples Hub and PR #352 remain untouched.


### Sprint G physical acceptance — 2026-12-16

Senior Pastor reported all six production iPhone acceptance criteria passed. G1 and G2 physical iPhone acceptance is complete. This does not certify unrelated Worship device checks, Android, or notification activation. No defects reported in these six checks.
