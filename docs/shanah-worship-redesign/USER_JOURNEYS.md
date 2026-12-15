# Shanah Worship — User Journeys

Journeys assume an authenticated choir member (or leader where noted) starting from Shanah City home → Worship / Choir group. Step counts are typical happy paths from code navigation; friction notes from layout/IA, not live timing studies.

## Member journeys

### 1. Find this week’s assigned songs

1. Open choir group (Worship workspace).
2. Scan home for **Next worship assignment** card (below chat).
3. Open plan / setlist from assignment CTA, **or** open Setlists tab → Current.

**Steps:** 2–4.  
**Friction:** Chat + quick actions push assignment below fold on phones; empty `plan.title` shows “Sunday Service” even on non-Sunday events.  
**Dead ends:** None if a published plan exists; empty assignment state is clear.

### 2. Find a particular song or recording

1. Setlists tab → Library / Favorites, **or** Recordings from quick action / explore.  
2. Scroll/filter within that surface.

**Steps:** 2–5+.  
**Friction:** No cross-surface search; must guess which tab owns the asset.  
**Dead ends:** Song may live only in planner library (`/worship/songs`) while choir library is separate — dual catalogs confuse.

### 3. Listen to a rehearsal recording

1. Quick action **Recordings** or Rehearsal Room → library.  
2. Open recording → play.

**Steps:** 2–3.  
**Friction:** Multiple entry points (duplicate nav); part vs full mix clarity varies.

### 4. Practice an assigned vocal/instrumental part

1. Open assignment or Rehearsal Room.  
2. Select part / open practice audio or recorder.  
3. Record or play stems (browser MediaRecorder or native).

**Steps:** 3–6.  
**Friction:** Advanced recording UX; permissions/device prompts; leader vs member paths differ. Documented in rehearsal recording docs.

### 5. View the next rehearsal

1. Home **Upcoming rehearsal** card, **or** Schedule → Calendar / My schedule.

**Steps:** 1–3.  
**Friction:** Low if card populated; calendar denser for leaders.

### 6. Confirm availability

1. Availability tab / center (or schedule deep link).  
2. Submit response for upcoming services/rehearsals.

**Steps:** 2–4.  
**Friction:** Separate from home checklist; members may miss it if they only use home.

### 7. Check personal service assignments

1. Home assignment card **or** My schedule.

**Steps:** 1–3.  
**Friction:** Role/part labels depend on plan publication quality.

### 8. Open the latest worship plan

1. Assignment CTA → service/plan view, **or** `/worship` planner (if member has planner access).

**Steps:** 1–3.  
**Friction:** Draft vs published rules; members cannot see drafts.

### 9. Communicate with the worship team

1. Use home chat preview, **or** Team Connect tab/page.

**Steps:** 1–2.  
**Friction:** Home chat consumes vertical space; long setlist pastes hard to read in bubbles.

### 10. Suggest a song

1. Explore → Song suggestions (or dedicated route).  
2. Submit form.

**Steps:** 2–3.  
**Friction:** Buried under Explore vs primary tabs.

### 11. Access worship training

1. Academy tab → courses/paths/lessons.

**Steps:** 2–4.  
**Friction:** Curriculum discoverability; training-required gate may block other features.

### 12. Review ministry announcements

1. Home announcements section (below explore), **or** Announcements surface.

**Steps:** 1–2.  
**Friction:** If storage empty, **sample** announcements appear — looks like production content. Position far below chat.

## Leader journeys (deltas)

| Task | Extra steps / friction |
|------|-------------------------|
| Publish / edit plan | Use `/worship` planner; manage gates; song library + charts |
| Review song suggestions | Suggestions review UI |
| Manage team roster / roles | Manage worship team from home |
| Team availability overview | Team availability pages |
| Studio / academy manage | Leader studio + academy manage routes |
| Announcements CRUD | Manage announcements (real store — avoid confusing with samples) |

Leaders also see draft plans and manage CTAs that members do not.

## Journey summary

| Pattern | Observation |
|---------|-------------|
| Home overload | Critical tasks (assignment, rehearsal, checklist, announcements) compete with chat |
| Dual surfaces | Choir workspace vs `/worship` planner splits mental model |
| Search gap | Cross-resource find requires tab hunting |
| Trust | Sample announcements undermine “real ministry” feel |
