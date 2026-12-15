# Shanah Worship — Authenticated Staging Audit (populated)

**Environment:** Neon `shanah-city-staging` (`soft-flower`) only.  
**Production:** No synthetic worship records written.  
**PR:** [#394](https://github.com/ashaibu0411/shanah-city/pull/394) remains draft.

## Test accounts (synthetic `@shanah-city-qa.invalid`)

| Role | User id | Staging access observed |
|------|---------|-------------------------|
| Regular choir member (Alto) | `qa-staging-worship-member` | Full choir home; assignment **Vocals (Alto)** · 4 songs; setlists/recordings/schedule |
| Instrumentalist (Keys) | `qa-staging-worship-instrumentalist` | Full choir home; musician assignment; same music surfaces |
| Worship leader | `qa-staging-worship-leader` | Group admin; Manage tab; planner access; populated dashboard |
| Senior Pastor (QA pastoral slot) | `qa-staging-worship-pastor` | Choir member + `PastoralRoleSlot.senior_pastor` + admin group; worship home populated |
| Non-member | `qa-staging-worship-outsider` | Join gate (“Before you serve”); setlists/recordings denied / redirected |

Provisioner (staging-guarded): `scripts/_staging-worship-qa-provision.ts`  
Sessions: mint into staging `Session` table only (local JSON auth store is insufficient for Vercel).

## Seeded synthetic data (staging)

| Asset | Detail |
|-------|--------|
| Published plan | **Saturday Prayer & Worship** · 2026-12-19 · 19:00 · 4 songs · team includes QA roles |
| Rehearsal on plan | 2026-12-18 · 18:30 |
| Second plan | Sunday Morning Worship · 2026-12-21 · 10:00 |
| Recordings | `[QA] Way Maker — Alto stem` / Full mix · `choir_shared` |
| Preparation row | Attempted for member (see limitation below) |

## Screenshot inventory

`docs/shanah-worship-redesign/screenshots/populated/`  
70 captures · roles × routes × {390,1440} · light · media blurred.  
Report: `POPULATED_CAPTURE_REPORT.json`.

### Workflow verification (populated)

| Workflow | Member | Instrumentalist | Leader | Pastor | Outsider |
|----------|--------|-----------------|--------|--------|----------|
| See next assignment | Pass | Pass | Pass | Pass | Blocked (join gate) |
| Open setlists / songs | Pass | Pass | Pass | Pass | Denied |
| Recordings library | Pass | Pass | Pass | Pass | Blocked |
| Rehearsal room | Pass | Pass | Pass | Pass | Blocked |
| My schedule | Pass | Pass | Pass | Pass | Blocked |
| Team Connect shell | Pass (empty chat) | Pass | Pass | Pass | Blocked |
| Worship planner `/worship` | Limited / view | Limited | Manage | Access | No |
| Authorization boundary | — | — | — | — | Pass |

## Functional limitations (live staging)

1. **Sample announcements still appear** when announcement JSON store is empty on Vercel (“Choir rehearsal this Saturday”) — confirmed on member/leader/pastor home. DB seed cannot fix JSON-only announcement storage on serverless.
2. **Team conversation empty** for QA users (no seeded chat) — UI loads; composer present; no synthetic messages to avoid cross-talk with real staging chat.
3. **Preparation checklist** shows standard 4 items (“Listen to assigned songs…”) with **0 of 4** — seed used non-matching item ids; checklist UX itself works.
4. **Global app chrome** (oversized headers + city bottom nav) still dominates; worship-specific 5-tab IA is **proposed only** (previews).
5. **Centralized worship search** does not exist yet — previews show proposed UX only; global header search is city-wide, not worship corpus search.
6. **Duplicate destinations** remain (quick actions + explore + tabs) — redesign addresses via Music hub.
7. **Recording audio** uses a short public Wikimedia sample for list UI; not a real rehearsal mix.
8. **PastoralRoleSlot** for Senior Pastor was pointed at the QA pastor user on **staging** for this audit — restore/review before any pastoral UAT that depends on the previous slot holder.

## Preview fidelity (Warm / Studio)

Previews intentionally propose:

- Five-tab worship shell: Home · Music · Schedule · Connect · More  
- Music hub grouping **existing** Setlists, Recordings, Rehearsal Room  
- Assignment → preparation → rehearsal → compact Team pulse  
- Top-bar **proposed** worship search (not shipped)

They must **not** be read as shipping AI search, Zoom, or new ministry products. Song titles and service labels match the staging QA plan.

## Cleanup (optional, staging only)

Remove rows where `id` / titles contain `qa-worship` / `[QA]` and users `qa-staging-worship-*` when the audit is closed. Do not run cleanup against production.
