# 4. Components and interactions

Verified in the rendered DOM. A plugin stylesheet loading is not treated as a feature unless the control was present.

## Navigation

- Desktop bar: logo, About, Locations, Events, Connect, Watch, Resources, Contact, and a blue Giving button.
- Connect and Watch are disclosure menus. An open-menu screenshot was not captured; the labels and destination links were in the accessibility tree (Connect leads to `/connect/`, Watch Live leaves the site).
- Mobile: a fixed Premium Addons menu container (`premium-mobile-menu-outer-container`, `top: 0`). Collapsed-header screenshots at 390px show a compact bar. The open sheet was not captured.
- Resources on the reference is an in-page jump (`#resources`) from the homepage bar and a real footer group.

## Hero

- One `<video>`, `autoplay` and `muted`, file `Change-Church-bg-video.mp4`.
- White headline over the video, blue and ghost buttons in a row on desktop and a stack on a narrow screen.

## Events

- Homepage and `/events/` expose `role="tab"` with All plus campus names. Homepage measurement listed those seven tabs twice because the control is duplicated in the DOM.
- Cards link to a detail URL such as `/emmanuel/` or `/?p=8075`.
- No Swiper or Slick instance was counted on the measured pages (`swiper: 0`, `slick: 0`), even though Swiper CSS is loaded. The event control that works is tabs, not a carousel.

## Media

- YouTube iframes on the homepage for the sermon and worship blocks. In the full-page capture those two panels painted black, so the players are present and the posters did not paint in headless Chromium.
- Vimeo on `/giving/` and `/gwinnett/`.
- Watch Live is an external online church, not an inline player.

## Forms

| Page | Fields seen | Submitted |
| --- | --- | --- |
| Contact | name, email, message, SMS opt-in | No |
| Plan a visit and repeated footer | email | No |
| Miracle Wall | first name, last name, email, prayer text, publication, reCAPTCHA | No |

## Motion that was measurable

| Name | Duration | Easing | Scope |
| --- | --- | --- | --- |
| `jkit-animated-dash` | 10s | ease | Icon/plugin decoration, repeated on every measured page |
| `jkit-animated-pulse` | 1s | ease | Same plugin set |
| `jkit-animated-swirl-in` | 0.4s | ease | Same plugin set |
| Hero video | Continuous | n/a | Homepage only, muted autoplay |
| `canvas.christmas__snow` | Fixed overlay | n/a | Christmas landing only |

No scroll-triggered reveal, parallax timeline, or accordion was confirmed. Hover color on Shanah’s own nav is defined in CSS (`color: #134cd9`). The reference buttons do not use a shadow transition. `prefers-reduced-motion` was not customized on the reference; the snow canvas and autoplay video would ignore it unless the plugins do.

## Always-on extras

- Living chat iframe, fixed.
- Back-to-top link, fixed.
- Social links: Facebook, Instagram, X, YouTube. Icon names in the accessibility tree were the icon-font names, which is a labeling gap.

## Shanah interactions already in production

- Sticky header, hover-open `<details>` menus, mobile `<dialog>` sheet, skip link.
- Public homepage: photo hero, one location, event cards, story split, empty-looking sermon panel in the capture, resource list, footer.
- App: bottom navigation, devotions, sign-in. Not a marketing site.
- Member features that the reference does not publish: authenticated giving history, kids check-in, marriage care, people directory, communications, certificates, fasting guide, upper room. Those stay. They are not missing public-website widgets.
