# Devotional Audio V2 — visual contact sheet

**Staging preview:** https://shanah-city-staging-git-feature-465a22-zaqnombre-9816s-projects.vercel.app

**Do not merge PR #179 until owner approves these renders.**

Regenerate:

```powershell
$env:PLAYWRIGHT_BASE_URL='http://127.0.0.1:3026'  # local dev with reachable DATABASE_URL
# Staging (Vercel Deployment Protection):
# $env:VERCEL_AUTOMATION_BYPASS_SECRET='…'
# $env:PLAYWRIGHT_BASE_URL='https://shanah-city-staging-git-feature-465a22-zaqnombre-9816s-projects.vercel.app'
npx playwright test -c playwright.devotion-audio-v2.config.ts
```

Open `CONTACT_SHEET.html` in a browser for side-by-side review.

## Capture matrix

| Surface | Mobile light | Mobile dark | Desktop light | Desktop dark |
|---------|--------------|-------------|---------------|--------------|
| Devotions home | `devotions-home-390x844-light.png` | `*-dark.png` | `devotions-home-1280x900-*.png` | |
| Tablet home | | | `devotions-home-768x1024-*.png` | |
| Read view | `devotion-read-390x844-*.png` | | | |
| Listen player | `devotion-listen-player-390x844-*.png` | | `devotion-listen-player-1280x900-*.png` | |
| Recording archive | `devotions-archive-390x844-*.png` (scroll on home) | | | |
| Mini-player | `devotion-mini-player-390x844-light.png` | | | |
| Offline dark | `devotions-offline-390x844-dark.png` | | | |
| Audio Studio | **Publisher-only** — capture after sign-in on `/admin/devotions` | | | |
| AI voice UI | Studio panel when `DEVOTION_NARRATION_ENABLED` is off shows audition disabled | | | |

## Device tests (not browser simulation)

| Test | Status |
|------|--------|
| iPhone microphone + lock screen controls | **Outstanding** — requires physical device |
| Android FCM / background audio | **Outstanding** — requires installed build |
| Offline download persistence after cold start | **Outstanding** — WebView storage may evict; document in release notes |
| Browser seek/range against private Blob | **Verified in code** — HTTP 200/206 handling + unit tests |

## Costs (estimated, from `docs/devotions/audio-v2.md`)

| Item | Estimate |
|------|----------|
| Google TTS after free tier (~30 × 3.5k chars/mo) | ~$1.68/mo |
| Blob growth (~30 × 3 MB/mo) | ~$0.002/mo storage overage |
| Heavy listen traffic (illustrative) | Variable; see doc |

**AI narration remains disabled** until `DEVOTION_NARRATION_ENABLED=true` and owner voice approval.