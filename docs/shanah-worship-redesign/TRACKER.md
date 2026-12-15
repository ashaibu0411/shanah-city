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
| **A** | Trust & usability | PR #395 — CI fix + migration pending |
| B | Studio shell + 5-tab nav + Music hub | Pending |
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
| Prod recovery snapshot | `snap-polished-morning-autwl84h` (`pre-choir-ministry-announcements-20261215`) |
| Historical announcement import | N/A — no durable legacy rows (empty hub table; JSON ephemeral) |
| Migration applied to production | Pending CI green + apply |
| Merged commit | Pending |
| Production deployment ID | Pending |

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
