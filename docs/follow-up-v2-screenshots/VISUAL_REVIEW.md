# Follow Up Ministry V2 — visual review package

**PR:** [#183](https://github.com/ashaibu0411/shanah-city/pull/183)  
**Status:** Synced with latest `main`. **Awaiting owner visual approval before production merge.**

## Owner checklist

- [ ] Leader overview (light/dark, mobile + desktop)
- [ ] Worker home (360×800 and 430×932)
- [ ] Guest directory and guest profile
- [ ] Assignments list **and assignment sheet** (`follow-up-assignment-sheet-390x844-*.png` — regenerate if missing)
- [ ] Callbacks and reports
- [ ] Admin mirror (`/admin/guests` overview + directory)

## Regenerate screenshots

See [README.md](./README.md). Requires QA sessions from `npx tsx scripts/follow-up-v2-qa-sessions.ts`.

## Notes

Staging Vercel builds may fail until preview CI is green; re-run Playwright after local `npm run build` succeeds.

Guest push/inbox deep links on production `main` stay `/follow-up/guests?guest={id}` until PR #183 merges.