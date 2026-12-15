# Shanah Worship — Route Inventory

Phase Zero audit. Source: `feature/shanah-worship-phase0-audit` against `origin/main` (`93dca751`).  
Group id: `group-choir` (`SHANAH_WORSHIP_GROUP_ID`).

## Architecture overview

Two surfaces share the worship group:

1. **Worship planner hub** — `/worship/*` (plan editing, service view, run sheet, shepherding entry).
2. **Shanah Worship (Choir) workspace** — `/groups/group-choir/*` (member home and ministry tools).

Members typically enter via Groups → Shanah Worship (Choir). Leaders with planner access also see a global **Worship** nav item (`permissions.canAccessWorshipPlanner`).

```mermaid
flowchart LR
  AppNav["App nav: Worship"] --> Planner["/worship"]
  Groups["Groups list"] --> ChoirHome["/groups/group-choir"]
  ChoirHome --> Setlists
  ChoirHome --> Rehearsal
  ChoirHome --> Recordings
  ChoirHome --> Schedule
  ChoirHome --> Academy
  ChoirHome --> Connect
  Planner --> Service["/worship/service"]
  Planner --> RunSheet["/worship/run-sheet"]
```

---

## `/worship/*` routes

| Route | File | Purpose |
|-------|------|---------|
| `/worship` | `src/app/worship/page.tsx` | Worship planner home |
| `/worship/service` | `src/app/worship/service/page.tsx` | Choir service view |
| `/worship/run-sheet` | `src/app/worship/run-sheet/page.tsx` | Run sheet |
| `/worship/shepherding` | `src/app/worship/shepherding/page.tsx` | Temperament shepherding hub entry |

---

## `/groups/group-choir/*` routes

| Route | File | Purpose |
|-------|------|---------|
| `/groups/group-choir` | `src/app/groups/[id]/page.tsx` → `ChoirGroupDashboard` | Worship home dashboard |
| `…/setlists` | `setlists/page.tsx` | Current / favorites / library setlists |
| `…/rehearsal` | `rehearsal/page.tsx` | Rehearsal Room |
| `…/rehearsal/recordings` | `rehearsal/recordings/page.tsx` | Recordings library |
| `…/my-schedule` | `my-schedule/page.tsx` | Personal service assignments |
| `…/calendar` | `calendar/page.tsx` | Worship calendar |
| `…/availability` | `availability/page.tsx` | Availability Center |
| `…/availability/team` | `availability/team/page.tsx` | Team availability (leaders) |
| `…/team` | `team/page.tsx` | Worship Team |
| `…/studio` | `studio/page.tsx` | Worship Leader Studio |
| `…/song-suggestions` | `song-suggestions/page.tsx` | Suggest songs |
| `…/song-suggestions/review` | `song-suggestions/review/page.tsx` | Leader review |
| `…/song-suggestions/[suggestionId]` | detail page | Suggestion detail |
| `…/resources` | `resources/page.tsx` | Ministry Resource Center |
| `…/resources/manage` | `resources/manage/page.tsx` | Resource management |
| `…/events` | `events/page.tsx` | Worship events |
| `…/events/[eventId]` | detail page | Event detail |
| `…/connect` | `connect/page.tsx` | Team Connect (chat) |
| `…/announcements` | `announcements/page.tsx` | Ministry announcements |
| `…/academy` | `academy/page.tsx` | Worship Academy home |
| `…/academy/courses` | courses list | |
| `…/academy/course/[courseId]` | course | |
| `…/academy/course/[courseId]/lesson/[lessonId]` | lesson | |
| `…/academy/path/[pathId]` | learning path | |
| `…/academy/my-learning` | progress | |
| `…/academy/manage` | curriculum manage | |
| `…/academy/achievements` | achievements | |

Choir-only routes call `notFound()` when `id !== group-choir`.

---

## API endpoints

### Planner

| Endpoint | File |
|----------|------|
| `/api/worship` | `src/app/api/worship/route.ts` |
| `/api/worship/songs` | `…/songs/route.ts` |
| `/api/worship/charts` | `…/charts/route.ts` |
| `/api/worship/practice-audio` | `…/practice-audio/route.ts` |
| `/api/worship/rehearsals` | `…/rehearsals/route.ts` |
| `/api/worship/schedule` | `…/schedule/route.ts` |
| `/api/cron/worship-reminders` | cron |
| `/api/choir/service-schedule` | choir service schedule |

### Choir workspace

| Endpoint | File |
|----------|------|
| `/api/groups/choir-home` | dashboard payload + preparation |
| `/api/groups/choir-setlists` | setlists |
| `/api/groups/choir-rehearsal` | rehearsal room |
| `/api/groups/choir/rehearsal-recordings` | library |
| `/api/groups/choir/rehearsal-recordings/upload` | upload |
| `/api/groups/choir-availability` | availability |
| `/api/groups/choir-calendar` | calendar |
| `/api/groups/choir-team` | team |
| `/api/groups/choir-leader-studio` | studio |
| `/api/groups/choir-song-suggestions` | suggestions |
| `/api/groups/choir-resources` | resources |
| `/api/groups/choir-events` | events |
| `/api/groups/choir-connect` | connect |
| `/api/groups/choir-announcements` | announcements |
| `/api/groups/choir-academy` | academy |
| `/api/unavailability` | time-away (choir calendar sync) |

---

## Database models (Prisma)

| Model | Role |
|-------|------|
| `WorshipServicePlan` | Service date/time, songs, team, notes, status |
| `WorshipScheduleRotation` | Rotation publish |
| `WorshipSongLibrary` | Shared song library |
| `WorshipRehearsalRecording` | Legacy planner audio |
| `ChoirServiceSchedule` | Programs/assignments |
| `ChoirPreparationChecklist` | Per-user prep by `planKey` |
| `ChoirRehearsalLibraryRecording` | Rehearsal library |

JSON/hybrid stores also power academy, availability, resources, and song suggestions (`data/choir-*.json` + `src/lib/stores/choir-*.ts`).

---

## External integrations

| Integration | Use |
|-------------|-----|
| Vercel Blob | Charts, practice audio, rehearsal uploads |
| Local `public/uploads/worship` | Fallback when blob disabled |
| YouTube oEmbed / embeds | Reference tracks and segments |
| Browser MediaRecorder + Capacitor native recorder | Part / long-form recording |
| Shanah Media Player | Playback |
| Push + `worship-reminders` cron | Notifications |
| Church calendar sync | Plans and unavailability |
| Zoom | Only via generic meeting URLs — **no worship-specific Zoom API** |

---

## Reusable pieces to preserve

- Worship plan data model and publish/draft permissions.
- Rehearsal recording upload/playback pipeline (`docs/CHOIR_REHEARSAL_RECORDING.md`).
- Song library + YouTube reference tooling.
- Availability / unavailability sync to calendar.
- Preparation checklist persistence.
- Group chat channel used by Team Connect.
- Academy curriculum storage and progress.
- Access helpers in `worship-access-server.ts` and per-feature `assertChoir*` gates.
