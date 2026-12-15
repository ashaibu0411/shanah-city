# Shanah Worship — Functional Inventory

Classification is based on code paths and data sources, not button visibility alone.

Legend: **Full** · **Hard** (works but high friction) · **Partial** · **Placeholder** · **Duplicate** · **Broken**

## Dashboard (`ChoirGroupDashboard`)

| Feature | Class | Notes |
|---------|-------|-------|
| Load home via `/api/groups/choir-home` | Full | Loading + error + retry present |
| Welcome / brand header | Full | Visual only |
| Pinned leadership announcement | Full | Only non-sample pinned rows |
| Team conversation embed | Hard | Live chat works; 320px + composer dominates mobile viewport |
| Quick actions | Full | Real hrefs |
| Next worship assignment | Full / Hard | Driven by published plans; empty title defaults to “Sunday Service” |
| Upcoming rehearsal | Full | Merges calendar rehearsals + plan-derived rows |
| Explore nav | Duplicate | Overlaps quick actions (recordings, schedule-adjacent) |
| Announcements list | Placeholder risk | Falls back to **sample** announcement when storage empty (`sampleAnnouncements`) |
| Preparation checklist | Full / Hard | Persisted; placed near bottom of dashboard |
| Word for team | Partial | Content block; verify pastoral source |
| Manage worship team (leaders) | Full | Opens manage flow |

## Setlists

| Feature | Class | Notes |
|---------|-------|-------|
| Current / favorites / library tabs | Full | `choir-setlists` API + favorites store |
| Song detail sheets | Full | Opens practice/listen surfaces |
| Search across library | Partial | No centralized worship search; local filters if any are tab-scoped |

## Rehearsal Room & recordings

| Feature | Class | Notes |
|---------|-------|-------|
| Rehearsal room segments | Full | Server-backed |
| Part recording (browser + native) | Full / Hard | Complex UX; see `CHOIR_REHEARSAL_RECORDING.md` |
| Recordings library + upload | Full | Blob/local upload |
| Duplicate nav to recordings | Duplicate | Home quick action + explore + rehearsal paths |

## Schedule & availability

| Feature | Class | Notes |
|---------|-------|-------|
| My schedule | Full | Assignments |
| Calendar | Full | Services + rehearsals |
| Availability center | Full | Member submissions |
| Team availability | Full | Leaders |
| Unavailability sync | Full | `/api/unavailability` |

## Team Connect / chat

| Feature | Class | Notes |
|---------|-------|-------|
| Full conversation (`/connect`) | Full | Group chat channel |
| Home preview composer | Hard | Same chat system; layout friction for long setlist messages |

## Song suggestions / resources / events / academy / studio

| Feature | Class | Notes |
|---------|-------|-------|
| Song suggestions + review | Full | JSON/DB hybrid |
| Resource center | Full | |
| Worship events | Full | |
| Academy courses/lessons/paths | Full / Partial | Curriculum quality varies; verify published vs draft |
| Leader studio | Full | Leaders only |
| Coming soon explore items | Placeholder | `comingSoon` flag exists on explore type (none currently set in default list) |

## Planner (`/worship`)

| Feature | Class | Notes |
|---------|-------|-------|
| Plan CRUD / publish | Full | Permission-gated |
| Song library / charts / YouTube | Full | |
| Practice audio / stems | Full / Hard | Advanced |
| Service + run sheet views | Full | |
| Shepherding hub entry | Full | Separate temperament product |

## Screenshot-specific defects (causes)

| Pastoral issue | Root cause (code) | Recommended fix (design phase only) |
|----------------|-------------------|-------------------------------------|
| Oversized global + ministry headers | App chrome + `ChoirGroupHeader` + section tabs stacked | Dedicated worship shell; collapse global chrome inside ministry |
| Team conversation too tall | `MESSAGE_AREA_MAX_HEIGHT_PX = 320` + composer + card chrome early in stack | Compact preview (3–5 messages), open full chat on Connect |
| Long setlists in narrow bubbles | Chat bubble layout not optimized for pasted setlists | Detect long/preformatted messages; use full-width card / “Open setlist” |
| Duplicate recordings/schedule nav | Quick actions + explore + tabs | Single primary destinations; secondary in Search |
| Inconsistent icons/type | Emoji explore vs SVG elsewhere; dual themes | One icon set + one type scale |
| Excessive gold/beige | Choir token set | Refine palette (proposed system) |
| Repeated photography | Hero/brand assets reused | Fewer, intentional images |
| Sample announcements in production | `listChoirAnnouncementFeed` uses `sampleAnnouncements` when empty | Empty state only; never sample in production feeds |
| Checklist too far down | Render order in `ChoirGroupDashboard` | Promote prep near assignment |
| “Sunday Service” on Sat Dec 19 7 PM | `title: plan.title?.trim() \|\| "Sunday Service"` | Default from weekday or require title; **do not rewrite live dates in audit** |
| No centralized search | No worship search index/API | Lightweight search — see `SEARCH_FEASIBILITY.md` |
