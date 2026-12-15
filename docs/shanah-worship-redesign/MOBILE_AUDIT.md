# Shanah Worship — Mobile Audit

## Target viewports

320 · 375 · 390 · 393 · 430 · 768 · 1024 · 1440 (light + dark).

## Capture status

- **Design previews:** responsive + dark toggle verified locally for warm/studio hubs (safe-area CSS, 5-tab bar, contrast notes in `ACCESSIBILITY_AND_RESPONSIVE.md`).
- **Live staging:** partial captures under `screenshots/live/` using synthetic QA sessions — see `AUTHENTICATED_AUDIT.md`. Populated choir member/leader matrix still needs dedicated worship test accounts.

## Structural mobile issues (code-backed)

| Issue | Evidence | Impact |
|-------|----------|--------|
| Stacked chrome | Global app header + `ChoirGroupHeader` + section tabs | First screen is mostly navigation |
| Chat-first home | Chat card early; `MESSAGE_AREA_MAX_HEIGHT_PX = 320` | Assignment / rehearsal / checklist below fold on 375–430 |
| Narrow chat for setlists | Bubble width ~ content column | Horizontal wrap / hard to scan |
| Duplicate destinations | Quick actions + explore | Extra scroll and cognitive load |
| Touch targets | Explore emoji rows vs button components | Inconsistent hit areas; verify ≥44×44 |
| Safe area | App shell patterns elsewhere; choir CSS does not specialize inset padding | Risk of home-indicator overlap on composer |
| Dark theme | Choir ivory/gold vars incomplete vs planner night tokens | Dark mode may look “beige night” or fall through inconsistently |
| Long pages | Home is multi-section | Need top/mid/bottom captures for review |

## Recommended capture matrix (per page)

For each primary route (`home`, setlists, recordings, rehearsal, schedule, availability, connect, team, academy, planner index):

1. Light 390 + 1440  
2. Dark 390 + 1440  
3. Empty / loading / error where UI supports it  
4. Leader vs member chrome if CTAs differ  

## Accessibility notes

- Contrast: gold on ivory may fail for small text — measure computed styles in DevTools.  
- Focus: verify tab order through home chat composer vs primary CTAs.  
- Motion: respect `prefers-reduced-motion` on any new motion in redesign.

## Do not change in Phase Zero

No production CSS/layout patches in this phase. Document only; fixes land after Senior Pastor design approval.
