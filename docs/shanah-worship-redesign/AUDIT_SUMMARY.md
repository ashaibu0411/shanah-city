# Shanah Worship — Phase Zero Audit Summary

Investigation and design-planning only. No production functionality, database records, permissions, or user-facing designs were modified.

## Verdict

Shanah Worship is a **dual-surface** product: a capable choir workspace (`/groups/group-choir`) plus a denser planner (`/worship`). Core workflows (plans, setlists, recordings, availability, academy, chat) are largely **fully functional**, but the **home dashboard hierarchy, duplicate navigation, incomplete dark theme, sample announcements, and missing search** create the friction visible in Senior Pastor screenshots.

## Architecture (preserve)

- Group id `group-choir` (`SHANAH_WORSHIP_GROUP_ID`).  
- Server permission helpers in `worship-access-server.ts` and choir `assertChoir*` / `canManage*` — **do not weaken**.  
- Integrations: Vercel Blob, YouTube embeds, MediaRecorder / native recording, push — no worship-specific Zoom API.  
- Reusable: assignment cards, rehearsal room, recordings library, availability, academy models, planner CRUD.

See `ROUTE_INVENTORY.md`, `PERMISSIONS_AUDIT.md`.

## Screenshot-specific findings

| Issue | Cause | Targeted fix |
|-------|-------|--------------|
| Oversized headers | Global app chrome + ministry header + tabs | Dedicated compact worship shell |
| Chat dominates | 320px message area + early stack position | Compact pulse + open Connect |
| Setlists in bubbles | Chat bubble layout | Long-message / setlist card |
| Duplicate recordings/schedule | Quick actions + explore + tabs | Single IA (`PROPOSED_DESIGN_SYSTEM.md`) |
| Icons / type inconsistency | Emoji explore vs SVG; dual themes | One icon + type scale |
| Gold / beige fatigue | Choir ivory-gold token set | Deeper accent, less wash |
| Repeated photography | Hero reuse | Sparse authentic imagery |
| Sample announcements | `sampleAnnouncements` when store empty | Empty state only |
| Checklist buried | Dashboard render order | Promote under assignment |
| “Sunday Service” Sat Dec 19 7 PM | Empty `plan.title` → default string | Better default / require title — **do not alter live dates in audit** |
| No search | No worship search API | Lightweight `choir-search` |

## Functional snapshot

Most features: **Full** or **Hard**. Notable: announcements **Placeholder risk**; explore/quick actions **Duplicate**; home chat **Hard**. Details: `FUNCTIONAL_INVENTORY.md`.

## User experience

Members can complete all listed journeys, but home puts **conversation before assignment**. Leaders additionally use `/worship` with a different visual language. See `USER_JOURNEYS.md`.

## Search

Feasible with Postgres/`ILIKE` over plans, songs, recordings, announcements (non-sample), academy, resources, events — permission-scoped. Exclude chat in v1. See `SEARCH_FEASIBILITY.md`.

## Deliverables in this package

| Doc | Status |
|-----|--------|
| `ROUTE_INVENTORY.md` | Complete |
| `CURRENT_DESIGN_SYSTEM.md` | Complete (source tokens; live computed capture tracked) |
| `FUNCTIONAL_INVENTORY.md` | Complete |
| `USER_JOURNEYS.md` | Complete |
| `MOBILE_AUDIT.md` | Complete (capture matrix + blockers) |
| `PERMISSIONS_AUDIT.md` | Complete |
| `SEARCH_FEASIBILITY.md` | Complete |
| `PROPOSED_DESIGN_SYSTEM.md` | Complete |
| `IMPLEMENTATION_PLAN.md` | Complete |
| `TRACKER.md` | Living |
| `previews/*.html` | High-fidelity HTML proposals |
| `screenshots/` | Capture status in TRACKER |

## Blockers / constraints

1. **Authenticated screenshot matrix** requires signed-in choir test accounts and a runnable app environment (worktree may lack `node_modules`); redaction required before pastoral sharing.  
2. **Design approval** required before any production UI merge.  
3. **Couples Hub / PR #352** must remain untouched; Phase Zero ships as its own draft PR.  
4. Do not “fix” service titles/dates by rewriting production plan rows during redesign.

## Preview (design refinement)

- Draft PR: https://github.com/ashaibu0411/shanah-city/pull/394  
- Comparison hub: `/worship-redesign-preview/` on staging (Deployment Protection)  
- **Warm** vs **Studio** dashboards linked from the hub and `TRACKER.md`  
- Five-tab IA (Home · Music · Schedule · Connect · More); Music groups setlists/recordings/rehearsal  
- Populated staging audit complete for member / instrumentalist / leader / pastor / outsider — see `AUTHENTICATED_AUDIT.md` + `screenshots/populated/`  

Static HTML only — production worship routes unchanged. Staging soft-flower only for synthetic data.
