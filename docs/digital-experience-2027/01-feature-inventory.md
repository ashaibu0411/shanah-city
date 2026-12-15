# 1. Change Church feature inventory

Source: Yoast page sitemap (93 URLs, all requested), homepage computed styles, and rendered screenshots on 13 December 2026. The post sitemap lists 102 additional event-recap URLs. Those posts were inventoried by URL and not each rendered; they use the same single-post template as the seasonal pages that were rendered.

## Platform

| Layer | Verified |
| --- | --- |
| Host | WP Engine, Cloudflare |
| CMS | WordPress 7.1.5 assets |
| Theme | OceanWP 4.2.8 |
| Builder | Elementor 4.4.1 and Elementor Pro |
| Add-ons | Jeg Elementor Kit, Essential Addons, Premium Addons, Happy Addons, Dynamic Visibility |
| Forms | Elementor forms, Fluent Forms on Miracle Wall |
| Chat | Living (`app.living.live`) iframe on measured pages |
| Video | Self-hosted MP4 hero, YouTube embeds, Vimeo embeds |
| Membership | External Church Community Builder login. Not entered. |
| Booking CSS | Amelia stylesheet is loaded globally. No booking calendar was visible on the measured pages. |
| Tables CSS | wpDataTables stylesheet is loaded globally. No data table was verified on the measured pages. |

## Public information architecture

**Home** (`/`)

- Promo tiles above the hero: Miracle Wall, Christmas at Change.
- Full-bleed muted autoplay video with the headline “Change your life. Change your world.”
- Actions: Watch Live (external `changechurch.online.church`), Plan Your Visit, Get Connected, Speaking Schedule.
- Times and locations: Gwinnett, DeKalb, Ewing, Westampton, and Global online times.
- Upcoming events with tabs: All, Ewing, Westampton, Gwinnett, DeKalb, Atlanta, Global.
- Vision and outreach tiles: NYC Collective, God Behind Bars, Hungry No More, Formation.
- Age-band ministry row: Littlez, Kidz, YTH, Young Adults.
- Latest Sermon and Change Worship video panels.
- Resources row.
- Dark footer: locations, about, involvement, ministries, giving, contact, social accounts.

**About and belief**

- `/about/` pastors and values, bio popups, Plan Your Visit, beliefs link.
- `/our-pastors/`, `/our-story/`, `/our-beliefs/`, `/salvation/`.

**Campuses**

- `/locations/`, `/gwinnett/`, `/dekalb/`, `/ewing/`, `/westampton/`, `/global/`, `/gwinnett-parking/`.
- Each campus page carries address, service times, and embedded video where published.

**Events**

- `/events/` with the same campus tabs as the homepage.
- Seasonal landings rendered in full: Christmas at Change, Emmanuel, Change at Home, NYE, Change R Us, Easter, anniversary, homecoming, and others in the sitemap.
- Christmas page adds a fixed snow canvas. That effect was not present on the other measured pages.

**Next generation and groups**

- `/nextgen/`, `/change-littlez/`, `/change-kidz/`, `/change-yth/`, `/change-young-adults/`, `/change-college/`.
- `/change-groups/`, `/dream-team/`, Change Track levels (`/change-track/`, 100, 200, 300, and four “base” pages).
- `/changeher-squads/`, `/mademen/`, `/mademen-elite/`, `/marriage/`.

**Watch and teaching**

- Watch Live leaves the site for `changechurch.online.church`.
- Homepage embeds two YouTube players and the giving/campus pages embed Vimeo.
- `/recent-sermons/`, `/speaking-schedule/`, series pages `/weoutsideseries/` and `/goatedgpt/`.
- Downloadable devotional PDF linked from the homepage resources row.

**Care and response**

- `/contact/` form: name, email, message, SMS opt-in.
- `/plan-a-visit/` and a repeated email capture on many pages.
- `/miracle-wall/` Fluent Form: first name, last name, email, prayer text, publication choice, reCAPTCHA.
- `/care-forms/`, `/mental-health-resources/`, `/good-grief-resources/`, `/good-grief-handouts/`.
- Praise report link in the footer goes to a CCB form. Not submitted.

**Giving and work**

- `/giving/` with an embedded Vimeo film and giving paths.
- `/stock-crypto-faqs/`.
- `/employment/`, employee benefit guide, federal labor-law page.

**Utility**

- `/privacy-policy/`, `/terms-of-service/`.
- Footer email field on interior pages (Elementor form).
- Fixed “back to top” control.
- Fixed Living chat launcher.

## What was not verified

- Contents of the CCB member area.
- Whether Amelia or wpDataTables render on an unsampled URL.
- Each of the 102 post-sitemap recaps as its own layout. Titles show past campus events, not a second design system.
- A successful open-state screenshot of the desktop Connect menu. The control exists; the first automated hover timed out. Mobile screenshots show the collapsed header.
