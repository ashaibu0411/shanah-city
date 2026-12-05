# Community V8

Premium social layout for `/community`, scoped with `.community-premium-v8`. Facebook and Instagram were used as quality references for hierarchy, story rings, underline filters, and a single playing video. The page keeps Shanah clay, navy, gold, and the existing type. It does not copy Facebook blue or the Instagram gradient.

## What changed

- Compact header with search and a messages link. The global notification bell stays in the app header.
- Composer keeps its draft and attached files when the sheet closes. Upload progress and retry stay with the file. The sheet body is 16px. Avatars in the bar are 36px and the photo, video, and story controls stay at 44px.
- Stories stay on the existing music, video, and photo flow. Unseen rings use clay and gold. Seen rings are sand. The rail is 64px and scrolls inside itself.
- Filters are an underline rail: All, Prayer, Praise, Updates, and Testimonies. The selected filter and scroll position are restored for this page.
- New videos store a poster captured from the local file at upload. Poster files are private. The viewer receives `/api/community/media/poster`, which checks the post again and returns the image bytes. It does not redirect to storage, and poster objects are not available from the general media stream. A clay and navy tile is used when no poster exists. The row hides when fewer than two clips are available. Preview deployments cannot write poster records into the production database.
- Social videos show the poster and a play button, start muted, and allow mute, seek, replay, and fullscreen. Only one feed video plays. Playback pauses offscreen and when the page is hidden.
- Profile photos load only when the avatar response is an image. Otherwise the card shows the author's initial.
- Confirmed synthetic fixture posts and stories are omitted from member feeds, search, and direct comment or reaction targets. Matching uses known fixture authors and media, not ordinary sentences. The rows are not deleted.

Marriage Counseling, messaging, fasting, Vision 2027, devotions, scripture, kids, follow-up, and the public site were not changed.
