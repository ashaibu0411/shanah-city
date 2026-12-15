# 6. Screenshot library

282 JPEGs in [screenshots/](screenshots/), about 76 MB, captured 13 December 2026 with Playwright Chromium, `fullPage: true`, quality 58.

These images are audit evidence. They include another church’s name, pastors, and artwork. Do not place them on shanahcity.org.

## Naming

`{host}__{path}-{width}.jpg`

- `lifechange-org-home-1440.jpg` is the homepage recapture at that width.
- `lifechange-org__about-390.jpg` is `/about/` at 390px.
- `shanahcity-org__home-1440.jpg` is the public site.
- `shanah-city-vercel-app__home-1440.jpg` is the installed-app origin.
- `shanah-city-vercel-app__sign-in-1440.jpg` and `__devotions-1440.jpg` are the public shells only.

## Widths

| Set | Widths |
| --- | --- |
| All 93 page-sitemap URLs | 390 and 1440 |
| Core templates (about, pastors, beliefs, campuses, events, giving, visit, connect, contact, miracle wall, kidz, men’s ministry, groups, sermons, Christmas, Emmanuel, dream team, next gen) | also 768, 1024, 1920 |
| Homepage | 390, 768, 1024, 1440, 1920, recaptured after the first pass timed out on a menu hover |
| Shanah public pages listed in the capture script | 390 and 1440, homepage also 768, 1024, 1920 |

## How to review

Start with:

- `lifechange-org-home-1440.jpg` and `lifechange-org-home-390.jpg`
- `shanahcity-org__home-1440.jpg` and `shanahcity-org__home-390.jpg`
- `shanah-city-vercel-app__home-1440.jpg`
- `lifechange-org__events-1440.jpg`
- `lifechange-org__gwinnett-1440.jpg`
- `lifechange-org__giving-1440.jpg`

Machine index of every file path is `inventory.json` under each page’s `shots` array.

## Not in the library

- Open desktop dropdown and open mobile sheet for Change Church.
- CCB login and any page behind it.
- The 102 post-sitemap recap URLs.
- Signed-in Shanah admin, finance, people, or kids screens.
