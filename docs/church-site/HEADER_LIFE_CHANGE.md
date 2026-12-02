# Church public header — Life.Church-style alignment

## Owner references

The written spec called for Life.Church–style header behavior (centered primary nav, compact official logo, white default bar, optional dark bar on hero pages, blue giving CTA, roomy dropdowns, mobile sheet).

**Owner reference PNGs were not found in this repository.** Implementation follows the written spec and existing Shanah assets in `src/lib/site.ts` (`brandLogos`), not pixel-matched comps.

## Comparison (spec vs. shipped)

| Area | Life.Church-style intent | Shanah implementation |
|------|--------------------------|----------------------|
| Layout (desktop) | Logo left, links centered, CTA right | CSS grid on `.church-header-inner` (≥1025px): logo column 1, `.church-header-nav-slot` column 2, `.church-header-end` column 3 |
| Logo | ~74×60 mark | `next/image` `74×60`; `object-fit: contain` in `website.css` |
| Logo asset | Official brand | `brandLogos.default` (light header), `brandLogos.dark` when `church-header--dark` |
| Default header | White bar | `.church-header` background `#fff`, subtle shadow |
| Dark hero option | Black/translucent bar | Optional `headerClassName="church-header--dark"` on `ChurchSiteFrame` |
| Giving CTA | Blue primary button | `.church-button.church-header-give` → `#134cd9` (`--church-blue`), label **Giving**, links to `/giving` |
| Dropdowns | Generous tap targets & spacing | Submenu `gap: 12px`, `padding: 18px 20px`, `top: calc(100% + 16px)`, centered under trigger |
| Mobile | Sheet + give | Full-height `<dialog>` sheet (max 420px), backdrop, full-width **Giving** in sheet |

## How to enable the dark header

Pass the class through the frame (e.g. from a page-specific layout wrapper):

```tsx
<ChurchSiteFrame typography={...} headerClassName="church-header--dark">
  {children}
</ChurchSiteFrame>
```

Default church layout remains the white header.

## Files touched

- `src/components/church-site/ChurchSiteFrame.tsx`
- `src/components/church-site/ChurchNavigation.tsx`
- `src/app/church-site/website.css`

## Visual capture (optional)

With the dev server on port 3000:

```bash
node scripts/church-site/capture-header-screenshots.mjs
```

Outputs PNGs under `docs/church-site/screenshots/` (desktop + mobile, default header).