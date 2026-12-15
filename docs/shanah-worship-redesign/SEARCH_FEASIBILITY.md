# Shanah Worship — Search Feasibility

Goal: lightweight centralized search over existing infrastructure. No AI search; no paid search SaaS.

## Candidate corpora

| Source | Searchable fields | Destination | Permission filter |
|--------|-------------------|-------------|-------------------|
| Worship plans / services | `title`, date, status, notes | Plan / service view | Members: published; leaders: drafts too |
| Plan songs / setlist items | Song title, key, order | Setlist / plan song | Same as plan |
| Song library (planner) | Title, artist, tags, lyrics excerpt | `/worship/songs/[id]` | Planner access |
| Choir setlist library / favorites | Title, artist, tags | Setlists detail | Choir membership |
| Rehearsal recordings | Title, part, date, visibility | Recordings player | Visibility + membership |
| Rehearsal room segments | Title, labels | Rehearsal room | Membership |
| Announcements | Title, body (non-sample only) | Announcement detail | Membership |
| Academy | Course/lesson title, path | Academy routes | Membership; manage for drafts |
| Resources | Title, category | Resource center | Membership |
| Song suggestions | Title, artist, status | Suggestions / review | Members own; leaders all |
| Events | Title, date, location | Event detail | Membership |
| Team directory | Display name, role (limited) | Team | Membership; redact contact as needed |
| Chat messages | **Optional / caution** | Connect deep link | Prefer **exclude** v1 |

## Existing indexes & storage

- Prisma Postgres: plans, songs, recordings, events, announcements (where modeled).  
- JSON / filesystem stores for some choir features (announcements sample fallback, suggestions) — search must call the same server loaders, not invent parallel indexes.  
- No dedicated full-text search table observed for worship; Postgres `ILIKE` / `to_tsvector` on a narrow set of columns is enough for v1.

## Proposed v1 API

`GET /api/groups/choir-search?q=&types=&limit=`

- Auth: `assertChoir*` / membership.  
- Query: trim, min length 2, max 40.  
- Parallel `Promise.all` queries with `take` caps (e.g. 5–8 per type).  
- Response: `{ results: [{ type, id, title, subtitle, href, permissionOk }] }`.  
- No cross-tenant leakage: always scope `groupId === SHANAH_WORSHIP_GROUP_ID`.

## Performance

| Concern | Mitigation |
|---------|------------|
| Cold multi-table query | Cap types; short timeouts; debounce UI 200–300ms |
| Lyrics/full text | Exclude body/lyrics from v1 or limit to title/artist |
| Chat | Exclude until product signs off |
| Indexes | Add btree/trigram only if measured slow; start without migrations if `ILIKE` on titles is fine |

## UI placement

- Primary: sticky search in dedicated worship shell (dashboard + all subpages).  
- Results grouped by type with icons consistent with proposed system.  
- Empty: “No matches” + shortcuts to Setlists / Recordings / Schedule.

## Out of scope for v1

- Semantic / AI ranking.  
- Algolia / Elastic / paid providers.  
- Searching private DMs or other ministries.
