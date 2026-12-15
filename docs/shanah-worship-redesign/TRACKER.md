# Shanah Worship Phase Zero — Tracker

Branch: `feature/shanah-worship-phase0-audit`  
Worktree: `shanah-wt-worship-audit`  
Base: `origin/main`  
Constraint: Do not touch Couples Hub / PR #352. No production worship UI/DB/permission changes.

## Checklist

| Item | Status |
|------|--------|
| Architecture / route inventory | Done |
| Current design system extract | Done (source); live computed DevTools capture pending auth env |
| Functional inventory + screenshot defect causes | Done |
| User journeys (member + leader) | Done |
| Permissions audit | Done |
| Search feasibility | Done |
| Proposed design system + implementation plan | Done |
| Audit summary | Done |
| HTML previews (10 surfaces) | Done — `docs/.../previews/` + `public/worship-redesign-preview/` |
| Authenticated screenshot matrix (8 widths × L/D) | Blocked — needs signed-in choir account + runnable app; matrix documented |
| Protected preview deploy for Pastor phone | Ready on staging (Vercel login / Deployment Protection) |
| Draft PR (docs + previews only) | Done — https://github.com/ashaibu0411/shanah-city/pull/394 (draft) |
| Senior Pastor design approval | Not started |
| Production redesign merge | Blocked until approval |

## Preview link

- Draft PR: https://github.com/ashaibu0411/shanah-city/pull/394  
- Staging preview host: https://shanah-city-staging-git-feature-9f2bdc-zaqnombre-9816s-projects.vercel.app  
- Phone path: https://shanah-city-staging-git-feature-9f2bdc-zaqnombre-9816s-projects.vercel.app/worship-redesign-preview/  

Vercel Deployment Protection may require Senior Pastor / team auth to open. Production `shanah-city` ignored this docs/static commit (expected).

## Screenshot inventory

Place redacted captures under `screenshots/`:

```
screenshots/
  home/
  setlists/
  recordings/
  rehearsal/
  schedule/
  availability/
  connect/
  team/
  academy/
  planner/
  states/   # empty, loading, error
```

Naming: `{route}-{viewport}-{theme}-{section}.png` e.g. `home-390-light-top.png`.

## Pastoral review notes

| Date | Reviewer | Decision | Notes |
|------|----------|----------|-------|
| — | — | — | — |

## Known blockers

1. Worktree may not have `node_modules` — theme inventory / local app for screenshots need install or main-repo env.  
2. Auth-gated pages — use authorized test accounts only; redact member PII.  
3. Sample announcements and title-default defects are **code-confirmed**; do not patch production in this PR.
