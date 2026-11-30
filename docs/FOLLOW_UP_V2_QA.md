# Follow Up Ministry V2 — visual QA

**Preview:** open the Vercel preview URL from PR #183 (branch `feature/follow-up-ministry-v2`).

## Screenshots required (synthetic / test guests only)

| View | Route | Widths |
|------|--------|--------|
| Leader overview | `/follow-up`, `/admin/guests` | 390px, 1280px |
| Worker overview | `/follow-up` (worker account) | 360px, 430px |
| Directory | `/follow-up/guests`, `/admin/guests/directory` | 390px |
| Guest profile | `/follow-up/guests/guest-1795454023855-zev04` (Test guest) | 390px, desktop |
| Tasks + assignment sheet | `/follow-up/assignments` | 390px |
| Callbacks | `/follow-up/callbacks` | 390px |
| Reports | `/follow-up/reports` | desktop |
| Admin workspace | `/admin/guests` | 390px, desktop |

Capture **light and dark** themes. Confirm fixed bottom nav and `safe-area-inset-bottom` padding.

## Do not merge until

- Owner approves visual design.
- Production notification hotfix (`1943990` on `main`) remains live; V2 updates guest deep links only **after** this PR merges.