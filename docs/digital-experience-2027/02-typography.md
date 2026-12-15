# 2. Typography

Measured in Chromium with `document.fonts`, stylesheet requests, and `getComputedStyle` on 13 December 2026.

## Families that actually render

| Family | Role on lifechange.org | Source | License for Shanah reuse |
| --- | --- | --- | --- |
| Lemon Milk | Hero H1, about H1/H2, some campus and event labels. Weight 700 is the face that loaded. Weights 400 and 600 are declared and stayed unloaded on the homepage. | Self-hosted with the WordPress theme. Not a Google Font. | Commercial. Do not copy the files or ship the family. |
| League Spartan | Navigation, buttons, most paragraphs, section kickers. Weights 400 and 600 loaded. | Google Fonts CSS | SIL Open Font License. Already used on shanahcity.org. |
| Figtree | Footer, form chrome, some buttons, the most frequent 14px text node. Weights 300–900 and italics are declared. Weight 400 loaded on the homepage. | Google Fonts CSS | SIL Open Font License. Already used on shanahcity.org. |
| League Gothic | Declared. Status stayed unloaded on the homepage, so it is not the rendered voice. | Google Fonts CSS | SIL Open Font License if ever used. Not recommended. |
| Georgia | Miracle Wall and parts of the Christmas page. A fallback, not the brand face. | System | System font. |
| Icon fonts | jkiticon, Font Awesome 5 and 6, dashicons, remixicon, swiper-icons, simple-line-icons, and others. | Plugin stylesheets | Icons, not reading text. Do not import the bundle. |

Web text is Lemon Milk plus League Spartan plus Figtree. Event posters (Christmas tiles, Miracle Wall art, outreach tiles) carry their own lettering inside images. That lettering is not a webfont and must not be traced into a Shanah font.

## Desktop type at 1440px and 1920px

| Role | Family | Size | Weight | Line height | Tracking | Transform | Color |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Homepage H1 | Lemon Milk | 80px | 700 | 80px | normal | capitalize | white |
| About H1 | Lemon Milk | 80px | 700 | 96px | normal | capitalize | white |
| About H2 “Our values” | Lemon Milk | 80px | 700 | 80px | -1px | uppercase | black |
| Homepage H2 kicker | League Spartan | 30px | 400 | 30px | normal | capitalize | white |
| H3 | Lemon Milk | 28–35px | 700 | about 1.4 | 0.5px on some | capitalize | white or black |
| H4–H6 | Not used as a scale on sampled pages | | | | | | |
| Nav / text buttons | League Spartan | 19px | 400 or 600 | 19–32px | normal | capitalize or none | black, or white on blue |
| Giving button | League Spartan | 19px | 600 | 19px | normal | uppercase | white on `#134cd9` |
| Body paragraph | League Spartan | 20–22px | 400 | 34–37px | normal | none | black or `#4a4a4a` |
| Dense UI / footer | Figtree | 14px | 400 | 25.2px | normal | none | black |
| Event labels | Lemon Milk | 20px | 700 | 20px | -1px | uppercase | black |

## Responsive scaling

Same breakpoints on the homepage and, separately, on shanahcity.org.

| Width | Change Church H1 | Change Church body `p` | Shanah public H1 |
| --- | --- | --- | --- |
| 390 | 23px / 23px Lemon Milk | 17px / 28.9px League Spartan | 23px / 23px League Spartan |
| 768 | 40px / 40px | 17px / 28.9px | 40px / 40px |
| 1024 | 40px / 40px | 17px / 28.9px | 40px / 40px |
| 1440 | 80px / 80px | 21px / 35.7px | 80px / 80px |
| 1920 | 80px / 80px | 21px / 35.7px | 80px / 80px |

The public Shanah homepage already copies this size ladder. It does it in League Spartan, not Lemon Milk. About-page H2 on Change Church jumps 35 → 60 → 80. Shanah’s H2 at 1440 is 50px with 3px tracking, which the reference does not do.

## Shanah app type

`shanah-city.vercel.app` renders Inter for headlines and body. The signed-in home H1 was 86.4px, weight 400, tracking -2.16px, sentence case. That is a different product from the public website. The root layout loads Inter for `--font-sans` and `--font-display`.

## Recommendation

Keep Figtree and League Spartan. They are already licensed and already on the public site. Do not add Lemon Milk. Do not add another display family unless the Senior Pastor approves a specific OFL or purchased face. Leave Inter on the app and admin workspaces.
