# 3. Color and visual design

Computed colors are counts of rendered nodes, not a brand guide the church published. Hex values below are the straight conversion of those RGB samples.

## Palette that repeats

| Token | RGB measured | Where |
| --- | --- | --- |
| Black | `rgb(0, 0, 0)` | Headlines on white, body, footer text |
| Ink gray | `rgb(74, 74, 74)` | Secondary copy |
| White | `rgb(255, 255, 255)` | Type on photos and on the blue button |
| Action blue | `rgb(19, 76, 217)` / `#134cd9` | Giving, Watch Live, Read Bio, Plan a Visit |
| Blue ghost | `rgba(19, 76, 217, 0)` | Outline buttons that keep the blue text or white text |
| Muted UI | `rgb(105, 114, 125)`, `rgb(73, 76, 79)` | Form and plugin chrome |
| Hairline gray | `rgb(241, 242, 243)` | Events page chips |
| Photo overlay | `rgba(0, 0, 0, 0.4)` | Occasional scrim |
| Miracle Wall teal | `rgb(16, 75, 114)` | That page only |
| Miracle Wall paper | `rgb(241, 233, 223)` | That page only |
| Christmas sage / gold / ivory | `rgb(236, 240, 231)`, `rgb(239, 219, 172)`, `rgb(255, 250, 240)` | Christmas landing only |

No sitewide gradient was required for the layout. Photography and a dark video carry the color. The blue is flat. Shadows on the measured buttons were `none`. Radius on those buttons is 5px. Padding is 16px, or 14px on outline buttons. Giving is about 150×51px. “Read Bio” is about 190×51px.

## Layout

- Pages are full-bleed. Content width followed the viewport at 390, 768, 1024, 1440, and 1920. There is no centered 1100px document column on the homepage.
- Interior text blocks still sit in Elementor containers, often near 1140–1280px, inside the full-bleed bands.
- Sections stack: promo, hero, locations, events, outreach, ministries, media, resources, footer.
- Campus cards are equal columns on desktop and a single column at 390px.
- Event cards use a fixed poster ratio with the title and a “More information” link under the image. Several December cards had artwork; older cards were type-only.
- Header on `/about/` computed as `position: relative`, not sticky. The homepage has no semantic `<header>` element; the bar is an Elementor section. Shanah’s `.church-header` is `position: sticky`.
- Footer is a black band with six link groups and a copyright line.
- Images: hero is a video, not a still. Campus and event images use cover-style crops. Alt text is present on some posters (“Emmanuel, God With Us”) and missing on others.

## What Shanah’s public site already shares

Measured on shanahcity.org at 1440px:

- Same action blue `#134cd9`.
- Black and white editorial bands.
- League Spartan headlines at the same 23 / 40 / 80 ladder.
- Figtree body at 16px / 1.8.
- Sticky white header, blue Giving button, full-bleed photo hero.
- Extra colors not on the reference: `rgb(240, 232, 219)` ivory and `rgb(0, 63, 117)` navy, each seen only a few times on the homepage.

## What the app uses instead

`shanah-city.vercel.app` is warm paper and navy: background around `#f5f2e8`, ink `rgb(25, 28, 36)`, clay `rgb(163, 70, 46)`, navy `rgb(16, 38, 74)`. That is the member product. It should not be replaced by the public site’s black-and-blue poster system, and the public site should not be restyled as the admin workspace.
