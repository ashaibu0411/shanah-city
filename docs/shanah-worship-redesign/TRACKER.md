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
| **A** | Trust & usability | **Merged** PR #395 → `2a198129` |
| **B** | Studio shell + 5-tab nav + Music hub | In progress — this branch |
| C | Search + Studio subpages | Pending |
| D | Verification, staging cleanup, deploy | Pending |

## Sprint A checklist

| Item | Status |
|------|--------|
| Remove sample announcement fallbacks | Done — storage-only feed |
| Durable announcements on Vercel (Postgres dual-store) | Done — `ChoirMinistryAnnouncement` + migration |
| Correct empty title defaults (no silent date rewrites) | Done — `worshipServiceDisplayTitle` |
| Dashboard order: assignment → prep → rehearsal → music → compact connect → announcements | Done |
| Remove duplicate Explore / non-music home shortcuts | Done |
| Compact Team Connect preview height | Done (`168px`, 5 messages) |
| Preparation checklist IDs listen\|practice\|notes\|availability | Verified + unit test |
| Automated tests for Sprint A | Done — `npm run test:worship:studio-sprint-a` |
| Prod recovery snapshot | `snap-polished-morning-autwl84h` (`pre-choir-ministry-announcements-20261215`) on `br-shy-math-aujxfhs0` |
| Historical announcement import | N/A — no durable legacy rows (empty hub table; JSON ephemeral) |
| Migration applied to production | Done — `ChoirMinistryAnnouncement` (idempotent `IF NOT EXISTS`); staging applied too |
| Staging CRUD smoke | Insert/edit/delete on soft-flower staging; leftover rows 0 |
| Production synthetic data | None left (`ChoirMinistryAnnouncement` count 0) |
| Worship dates after migrate | Unchanged: `2026-12-06 10:00`, `2026-12-13 10:00`, `2026-12-19 19:00` |
| Merged commit | `2a198129` (PR #395) |
| Production deployment | Pending Ready — Vercel `2AC27L5nGVGpCRRLUJ8JcZcc2g8F` / `dpl_2AC27L5nGVGpCRRLUJ8JcZcc2g8F` |

## Sprint B checklist

| Item | Status |
|------|--------|
| Studio palette + dark tokens on shell | In progress |
| Persistent tabs Home · Music · Schedule · Connect · More | In progress |
| Music hub (setlists / recordings / rehearsal) | In progress |
| Compact headers + safe-area + exit to Shanah City | In progress |
| Wrap schedule / connect / music subroutes in shell | In progress |
| Preserve choir vs planner auth boundaries | Yes — routes unchanged |

## Physical device tests (outstanding — not blocking deploy)

| Test | Status | Notes |
|------|--------|-------|
| iPhone Team Connect + audio seek | Outstanding | Record after Studio shell ships |
| Android dark mode + safe-area | Outstanding | Sprint B/D |
| Native recording upload on device | Outstanding | Sprint D |

## Preview / Phase Zero references

- Comparison hub (staging): `/worship-redesign-preview/`
- Studio dashboard preview: `/worship-redesign-preview/studio/01-dashboard.html`
- Authenticated audit: `AUTHENTICATED_AUDIT.md`
- Implementation plan: `IMPLEMENTATION_PLAN.md`
