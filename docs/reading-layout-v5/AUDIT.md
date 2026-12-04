# Reading layout V5 — route audit

Shared rules live in `src/app/reading-layout.css` and apply inside `.app-main`, which already supplies the 16px mobile gutter (`px-4`, `lg:px-6`).

- Reading pages: `reading-page`, max-width 760px, no second horizontal padding.
- Directories and dashboards: `directory-page`, max-width 1120px.
- Long-form type: `reading-prose` (16px body, 1.7 line height). Section breaks use `reading-section`.
- Functional cards opt in with `reading-keep`.
- Forms: `form-page` sets 16px fields and 44px controls. Textareas grow with content unless marked `data-no-autogrow`.
- Public website About keeps its own container. Heading sizes in this system apply only under `.app-main`.

## Changed

| Surface | What changed |
| --- | --- |
| Fasting and Prayer index | Directory column. Prayer-time and fasting boxes stay functional cards. Day journey cards stay interactive. |
| Fasting day pages | Reading column and divider sections. Scripture links unchanged. |
| Daily devotion detail | Removed the card around the article. Body type is 16px. |
| Devotions directory | Wider directory column. Devotion cards stay. |
| Scripture Reader sheet | 16px gutter and field type. Desktop sheet width 760px. Open, translation, and verse behavior unchanged. |
| About, mission, vision, pillars | App column uses the reading width. Photos, copy, and flip cards unchanged. Public site container unchanged. |
| Marriage counseling lesson | Phone-width frame replaced with the reading column. Question cards and submission stay. |
| Marriage program about | Reading column. The surrounding card is a section. |
| 2027 Vision Center | Dashboard uses the directory width. The vision document is a 760px reading column. Suggest-change controls stay cards. |
| Worship announcements | Reading column. Announcement text uses section dividers. Polls stay a card. |
| Worship event detail | Description, facts, and recap are sections. Artwork, RSVP, and team-interest form stay. |
| Ministry resources | Directory width. Tool cards stay. |
| Worship Academy | Course lists use the directory width. A lesson uses the reading column. Article text is 16px. Video and quiz cards stay. |
| Sermons archive | Directory width. Media cards stay. |
| Church calendar | Directory width. Month grid and RSVP stay. |
| Weekly bulletin | Shared with the public site. Layout and branding kept. Editor fields already use 16px type. |
| Couples devotionals | Reading column at 760px. The daily article is a section. The full-screen reader keeps a 16px inset. |
| Guest connect | Reading and form column inside the app. 16px fields and 44px controls. |

## Already met the standard

- Home. Section order and shortcut cards are unchanged. The shell gutter is already 16px.
- Messaging, including ministry chat and Team Connect. Composer, keyboard, and safe area were not edited.
- Fixed bottom navigation, status bar, and safe-area handling in the app shell.
- Training handout viewer. It is a full-bleed document viewer, not a text column.
- Counselor dashboards and comparison views. They stay wide operational tools.
- Giving, shop, check-in, and kids pickup. They are workflows, not reading pages.
- Terms, Privacy, and SMS consent. These routes use the public compliance column (`max-w-3xl`, 16px gutter) on every host, including the app. SMS fields use the shared 16px form type. Consent copy is unchanged.

## Exceptions

- Public website chrome, homepage, and the weekly bulletin card. Shared branding stays as published.
- Sermon archive cards. This route is a media directory, not sermon-note prose. Notes inside a sermon record were not a separate long-form route.
- Event artwork and event records. Only the reading sections around them changed.
- Messaging density, including the five-line composer cap.
- Marriage written answers keep `data-no-autogrow` so the existing iOS textarea behavior stays in place.
- Couples hub pages other than devotionals keep their own padding token so sheets and carousels do not lose their inset.

## Visual check

Browser screenshots, not a physical phone, are in `docs/reading-layout-v5/screenshots`. Widths were 360, 390, 430, 768, and 1440 in light and dark. No horizontal overflow was measured. At 1440 the fasting day and About columns are 760px inside the app. The public church host About page stays outside the app shell at 1120px. Production screenshots labeled `before-` are the previous release. Local screenshots labeled `after-` are this branch.
