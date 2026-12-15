# Shanah Worship — Permissions Audit

## Core access (`src/lib/worship-access-server.ts`)

| Helper | Rule |
|--------|------|
| `isWorshipGroup` | Configured group id or name contains “worship”/“choir” |
| `canAccessWorshipPlanner` | Site admin **or** worship-group member |
| `canManageWorshipPlan` / `isWorshipGroupLeaderOrAssistant` | Group leader or assistant only (site admins who are only members stay on member view for manage) |
| `canViewWorshipServicePlan` | Managers see drafts; members see **published** only |

Session flags: `getWorshipPermissions` → `canAccessWorshipPlanner`, `canManageWorshipPlan` (`session-permissions.ts`).

## Choir feature gates

Pattern: `groupId === SHANAH_WORSHIP_GROUP_ID` + membership; many features also block when `isMemberTrainingRequired`; manage = leader/assistant and often site admin.

| Area | Access | Manage |
|------|--------|--------|
| Announcements | Member (or site admin) | `canManageChoirAnnouncements` |
| Connect / chat | Member | — |
| Resources | Member | Manage routes for leaders |
| Song suggestions | Member | Review for managers |
| Events | Member | Leaders/assistants (`canManageGroupEvents` — site admin does **not** auto-bypass for worship group events) |
| Availability / team / setlists / rehearsal / recordings / academy / studio | Matching `assertChoir*` / `canManage*` in `choir-*-server.ts` | |

Unavailability: `canViewUnavailabilityForGroup` / `canReviewUnavailabilityForGroup`.

## Roles in plans

`WORSHIP_ROLES` / `WORSHIP_PART_ROLES` in `worship-types.ts` for vocal/instrumental assignments.

## Search permission implications

Centralized search must filter by the same gates:

- Draft plans: leaders only.
- Personal availability / checklist: self only.
- Recordings visibility fields on `ChoirRehearsalLibraryRecording`.
- Academy manage surfaces: leaders.
- Chat message bodies: participants only — **do not index private chat into a ministry-wide search** without an explicit product decision.

## Preserve

Do not weaken these boundaries during redesign. UI may reorganize entry points; authorization remains server-side.
