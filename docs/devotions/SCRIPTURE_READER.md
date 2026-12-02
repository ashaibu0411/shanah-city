# Devotion Scripture Reader

## Behavior

- Scripture references in devotion body, legacy verse/reference/prayer, **Further Studies**, and prayer sections are auto-linked (no manual markup).
- Default Bible translation: editor selection on the devotion, else markers in **Main Scripture** text, else **KJV** (never silent substitution).
- **KJV** loads in-app via [bible-api.com](https://bible-api.com) (public domain).
- **NKJV, NIV, ESV, NLT, AMP** open **Bible Gateway** for the exact translation when in-app text is not licensed.

## Admin

Devotion Studio → **Default scripture translation** select saves to `scriptureTranslation`.

## Tests

```bash
npm run test:devotion:scripture
```

## Preview QA

1. Open a published devotion with `John 3:16` and `Romans 8:28` in Further Studies.
2. Tap links (subtle blue) → bottom sheet with prev/next, translation select, copy (KJV).
3. Close sheet → scroll position restored.
4. Repeat in dark mode (app + web).