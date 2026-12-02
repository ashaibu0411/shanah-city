# Follow Up Ministry V2 — screenshot bundle

**Staging preview (PR #183):** https://shanah-city-staging-git-feature-96d0aa-zaqnombre-9816s-projects.vercel.app

**Production notification hotfix stays on `main`:** guest push/inbox deep links remain `/follow-up/guests?guest={id}` until this PR merges and ships.

## Regenerate captures (local, production DB read + synthetic sessions)

```powershell
npx tsx scripts/follow-up-v2-qa-sessions.ts
$env:PLAYWRIGHT_BASE_URL='http://127.0.0.1:3025'
npm run dev -- -p 3025
# In another terminal:
npx playwright test -c playwright.follow-up-v2.config.ts
```

Preview deployments with Vercel Deployment Protection also need `VERCEL_AUTOMATION_BYPASS_SECRET` on the Playwright config.

## Comparison grid

| Area | Light mobile (390) | Dark mobile (390) | Desktop (1280) |
|------|-------------------|-------------------|----------------|
| Leader overview | `follow-up-overview-leader-390x844-light.png` | `follow-up-overview-leader-390x844-dark.png` | `follow-up-overview-leader-1280x900-*.png` |
| Worker overview | `follow-up-overview-worker-360x800-*.png` | same | — |
| Directory | `follow-up-directory-390x844-*.png` | | |
| Guest profile | `follow-up-guest-profile-390x844-*.png` | | `follow-up-guest-profile-1280x900-*.png` |
| Assignments | `follow-up-assignments-390x844-*.png` | | |
| Assignment sheet | `follow-up-assignment-sheet-390x844-*.png` | | |
| Admin mirror | `admin-guests-overview-*`, `admin-guests-directory-*` | | |

Do **not** merge PR #183 until owner approves these renders.