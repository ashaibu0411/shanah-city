# Choir ministry announcements — Vercel durability

## Finding (Sprint A)

JSON-on-disk stores under the serverless filesystem are **ephemeral on Vercel**. Announcements written only to `choir-announcements.json` can disappear after deploys or cold instance rotation.

## Fix

- Prisma model `ChoirMinistryAnnouncement` (migration `20261215220000_choir_ministry_announcements`).
- Runtime dual-store: Postgres when `useDatabase()` is true; JSON fallback for local/dev without DB.
- Feed builders never invent sample/demo announcements; empty store → empty UI.

## Ops

Run `npm run db:deploy` (or staging equivalent) before relying on durable announcements in each environment.
