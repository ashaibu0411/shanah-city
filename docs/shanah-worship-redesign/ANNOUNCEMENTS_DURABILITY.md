# Choir ministry announcements — Vercel durability

## Finding (Sprint A)

JSON-on-disk stores under the serverless filesystem are **ephemeral on Vercel**. Announcements written only to `choir-announcements.json` can disappear after deploys or cold instance rotation.

## Fix

- Prisma model `ChoirMinistryAnnouncement` (migration `20261215220000_choir_ministry_announcements`).
- Runtime dual-store: Postgres when `useDatabase()` is true; JSON fallback for local/dev without DB.
- Feed builders never invent sample/demo announcements; empty store → empty UI.

## Ops

Run `npm run db:deploy` (or staging equivalent) before relying on durable announcements in each environment.

## Pre-migration inspection (2026-12-15)

| Check | Result |
|-------|--------|
| Production recovery snapshot | `snap-polished-morning-autwl84h` (`pre-choir-ministry-announcements-20261215`) on `br-shy-math-aujxfhs0` |
| `ChoirMinistryAnnouncement` before migrate | Absent |
| `GroupMinistryHubAnnouncement` rows | 0 |
| JSON `choir-announcements.json` on Vercel | Ephemeral / not durable — nothing legitimate to import |
| Migration SQL | `CREATE TABLE/INDEX IF NOT EXISTS` only — no seed/sample INSERTs |
| Worship plan dates (baseline) | `2026-12-06 10:00`, `2026-12-13 10:00`, `2026-12-19 19:00` unchanged on migration temp branch |
| Preparation checklist IDs in prod | `listen` \| `practice` \| `notes` \| `availability` only |

Leadership create / pin / delete remain gated by `canManageChoirAnnouncements` (site admin or group event managers).
