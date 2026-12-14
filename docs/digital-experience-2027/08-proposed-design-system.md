# 8. Proposed Shanah design system

Pastor decisions on 13 December 2026:

1. Primary action color is navy `#10264A`. Gold `#C9A66B` is the signature accent. Borrowed blue `#134cd9` is retired for new public work.
2. League Spartan and Figtree stay. Lemon Milk is not purchased. League Spartan ExtraBold is the recommended cinematic headline. Montserrat ExtraBold is shown beside it on the preview. Cormorant Garamond is limited to a scripture line.
3. The headline remains “Changing lives to higher levels in God.”
4. The hero is configurable: authentic photography or a muted film, with a still fallback on a phone and when reduced motion is on. No film file is in the public library yet, so the preview keeps the photograph.
5. Administrative workspaces stay as they are. The member website and the member phone experience are in scope for a later phase. The preview does not replace them.

The public website and the member app stay two surfaces until a later approved phase. The preview routes under `/design-preview/2027` demonstrate the public direction and a proposed member home. They do not replace production pages.

The public website and the member app stay two surfaces. The public site may become more editorial. The app keeps porcelain, navy, gold, and Inter.

## Principles taken from the reference, without its brand

- One job per band: arrive, worship, belong, give.
- Type large enough to read across a room photo.
- Photography full width. No card grid as the hero.
- Next steps are real links, not decorations.
- Black and white sections are allowed on the public site. They already exist on shanahcity.org.
- Motion stays quiet. No snow, no autoplay video unless a real Shanah film is rights-cleared. Still photography is the default.

## Public tokens

| Role | Value | Note |
| --- | --- | --- |
| Paper | `#f8f7f4` | Existing warm paper. Use for a quiet band between black sections. |
| White | `#ffffff` | Header and form surfaces. |
| Black | `#161616` | Already `--church-ink`. Editorial bands and footer. |
| Navy | `#10264a` | Primary action color. Replaces borrowed `#134cd9` on new public work. |
| Gold | `#c9a66b` | A 2px rule or a short kicker. Not a gradient and not body text. |
| Clay | `#c45d3e` | App and admin only. Not a public-site accent. |
| Body text | `#161616` on paper, `#ffffff` on black or on a photo scrim of `rgba(16, 38, 74, 0.45)`. |

The live public Giving button is still `#134cd9` until Phase 1. The preview uses navy.

## Public type

| Role | Family | Desktop | Phone |
| --- | --- | --- | --- |
| Hero | League Spartan ExtraBold (800). Montserrat ExtraBold is the comparison only. | clamp, up to about 6.4rem | about 2.7rem |
| Section title | League Spartan 600 | 40–48px / 1.05 | 28px / 1.1 |
| Kicker | League Spartan 500, not all-caps tracking of 3px | 16px | 14px |
| Body | Figtree 400 | 18px / 1.6 | 17px / 1.7 |
| Button | League Spartan 600 | 16px | 16px |
| Caption | Figtree 400 | 14px / 1.5 | 14px |

Do not add Lemon Milk. Do not set event-card titles in Inter. H4–H6 are unused on the reference; Shanah public pages can stay with one H1 and H2 sections.

## Public controls

- Header stays sticky. The reference bar is not sticky; Shanah’s is easier to use and should remain.
- Primary button: navy fill, white type, min-height 48px. The preview uses a square editorial button rather than a 25px pill.
- Secondary button: transparent, white or navy 1px border.
- Event cards: image on top, title, time, one text link. No nested cards.
- Aurora is the street address. Accra is the recorded campus without a street. Online is the stream. No fourth campus.
- Footer: visit, watch, give, contact. Social links need visible names, not icon-font names.

## App and admin

Admin workspaces stay on their current design. The member home is in scope later. The preview at `/design-preview/2027/member` shows a proposed desktop and phone layout and does not change `AppShell`. PWA `start_url` `/`, standalone display, and the host-only session cookie stay.

## Imagery

Only photographs Shanah already has rights to use, including the current church-site set. Empty sermon panels should use a real still or be removed. Do not generate pictures of the congregation.

## Homepage preview

The review routes under `/design-preview/2027` use this system. [homepage-preview.html](homepage-preview.html) is the earlier static sketch.
