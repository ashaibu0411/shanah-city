# Shanah City Digital Experience 2027 — Phase Zero

Captured 13 December 2026. This folder is the review pack. It does not change the live site, the app, authentication, giving, or the installed PWA.

## What was audited

[https://lifechange.org/](https://lifechange.org/) is the public website of **Change Church** (WordPress on WP Engine, OceanWP theme, Elementor). It is not Life.Church. The audit used Playwright Chromium, computed styles, network font and stylesheet requests, and full-page screenshots. Private member dashboards were not opened. The Change Church login at `changechurch.ccbchurch.com` was recorded as an external link only.

Shanah was compared at [https://shanahcity.org/](https://shanahcity.org/), [https://shanah-city.vercel.app/](https://shanah-city.vercel.app/), and the public sign-in and devotions shells. Signed-in member and admin screens were described from the current product, not by signing in during this pass.

## Read in this order

1. [Feature inventory](01-feature-inventory.md)
2. [Typography](02-typography.md)
3. [Color and visual design](03-visual-design.md)
4. [Components and interactions](04-components-interactions.md)
5. [Responsive layout](05-responsive.md)
6. [Screenshot library](06-screenshot-library.md)
7. [Gap analysis](07-gap-analysis.md)
8. [Proposed Shanah design system](08-proposed-design-system.md)
9. [Component architecture](09-component-architecture.md)
10. [Phased tracker](10-phased-tracker.md)
11. [Feature matrix](11-feature-matrix.md)
12. [Member experience](12-member-experience.md)

Review the interactive previews at `/design-preview/2027` on the draft pull request deployment. They are not linked from the live homepage. The earlier [homepage-preview.html](homepage-preview.html) is the first static sketch and is superseded by those routes.

## Evidence

- `inventory.json` — per-page status, headings, computed styles, and screenshot paths for 93 sitemap pages.
- `screenshots/` — 282 JPEG full-page captures, about 76 MB. These are reference records. Do not crop them into Shanah pages or treat them as licensed artwork.

## Approval gate

No visual rebuild starts until the Senior Pastor approves the design system and the homepage preview. Existing production features stay as they are until that approval names a phase.
