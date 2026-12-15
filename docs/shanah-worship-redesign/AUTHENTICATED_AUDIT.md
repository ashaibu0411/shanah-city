# Shanah Worship — Authenticated Audit Status

## Policy

- Authorized test sessions only (synthetic `@shanah-city-qa.invalid` where used).
- Do not bypass auth for real pastoral member data in published previews.
- Redesign HTML previews use sanitized sample copy only.

## Sessions used (staging)

| Key | Role intent | Worship access observed |
|-----|-------------|-------------------------|
| `assignAdmin` | Staging QA site admin | Can open choir **setlists** (empty published state), schedule/connect shells; home sometimes shows sign-in / join chrome depending on session hydration |
| `followUpLeader` | Follow-up ministry QA | **Not** on worship roster — sees “Before you serve” / join team gate on choir home |
| Dedicated choir member test login | Required | **Not available** in this environment |
| Dedicated worship leader test login | Required | **Not available** in this environment |

Captures: `screenshots/live/` + `CAPTURE_REPORT.json` (Playwright + deployment-protection bypass; images blurred for media).

## Confirmed from live staging UI (admin setlists)

- Cream page + gold active tab on setlists (“Setlist / Library / Favorites”).
- Oversized ministry header stack under global Shanah City chrome.
- Empty state: “No setlist published yet” (trustworthy empty copy here).
- Global bottom nav remains city-wide (Home / Community / Devotions / Media / More) — not worship-specific.

## Still incomplete

Full member + leader journeys with **populated** assignment, chat, recordings, and checklist require worship-roster test accounts. Follow-up QA identities are insufficient.

## Next owner action

Provision two staging users on `group-choir` (member + leader/assistant), refresh QA cookies, re-run `scripts/_worship-auth-audit-capture.mjs`, then expand the viewport/theme matrix in `MOBILE_AUDIT.md`.
