# Miracle Wall — product spec (MVP)

See acceptance checklist in `ACCEPTANCE.md`.

## Feature flags

- `MIRACLE_WALL_ENABLED` — server/API (default off)
- `NEXT_PUBLIC_MIRACLE_WALL_ENABLED` — UI (both required for pages)

## Routes

| Route | Purpose |
|-------|---------|
| `/miracle-wall` | Public approved wall |
| `/miracle-wall/submit` | Submit flow |
| `/miracle-wall/my` | Signed-in My Prayers |
| `/miracle-wall/join` | Service QR landing |
| `/admin/miracle-wall` | Prayer Warriors moderation |

## Notifications

Form type `miracle_wall_request` routes to admin + prayer group via existing form-notification dispatch.

Migration: `20261201120000_miracle_wall_mvp`.