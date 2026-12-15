# 5. Responsive layout

Viewports captured: 390, 768, 1024, 1440, 1920. Every page in the page sitemap has a 1440px full-page JPEG and a 390px full-page JPEG. The core templates also have 768, 1024, and 1920.

## Breakpoints that change type

Change Church does not fluidly scale the hero. It steps:

- Under 768px the homepage H1 is 23px.
- From 768 through 1024 it is 40px.
- At 1440 and 1920 it is 80px.

Body copy steps from 17px to 21px at the wide desktop. Line length stays inside the viewport (`scrollWidth` matched the viewport at every tested width), so the pages are not causing horizontal scroll in Chromium.

## Desktop, 1440 and 1920

- Header is one row: mark, links, Giving.
- Hero headline is two short lines over video.
- Locations are a row of campus cards.
- Events are a wrapping grid under a tab strip.
- Outreach posters sit in a row.
- Ministry descriptions sit in equal columns.
- Sermon and worship sit side by side.
- Footer groups sit in one band.

1920px did not introduce a new layout. Type sizes matched 1440px. Extra space stays in the full-bleed media.

## Tablet, 768 and 1024

- H1 drops to 40px on both the reference and shanahcity.org.
- 1024px still shows a desktop-like header on Shanah (nav links remain). The reference header element was not a `<header>`, so a link-size sample was not available; the full-page shots show the bar compressing rather than becoming the phone sheet.
- Grids begin to wrap. Campus cards and event cards go to two columns before they become one.

## Phone, 390

- Reference homepage becomes a single column: promo, video headline, stacked actions, one campus card after another, event tabs that wrap, stacked ministry copy, stacked video panels, then the footer links.
- Shanah at 390 uses the hamburger. Header is sticky. H1 is also 23px. The photo hero remains full width. Event cards stack. The sermon block is a tall empty rectangle in the capture.
- Touch targets on the reference Giving button are about 51px tall on desktop. Phone padding was not separately measured; the stacked buttons in the 390px screenshot are full width and visually taller than 44px.

## Sticky and fixed

| Surface | Behavior |
| --- | --- |
| Change Church about header | `relative` |
| Change Church chat, mobile menu shell, back to top | `fixed` |
| Shanah public header | `sticky`, `top: 0` |
| Shanah skip link | `fixed` |
| Shanah boot splash | `fixed` until the app shell finishes |

## Reduced motion and images

The reference hero video autoplays muted. A phone on a slow connection still downloads that MP4. Shanah’s hero is a still photograph, which is the better default for the church’s own photography and for data use. Seasonal snow on one Change Church page should not be copied.
