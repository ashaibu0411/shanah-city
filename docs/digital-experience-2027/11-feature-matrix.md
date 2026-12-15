# 11. Feature matrix

Decisions recorded 13 December 2026 are applied here. The reference is Change Church at lifechange.org: 93 public pages rendered, 102 post-sitemap recaps inventoried by URL only. Shanah equivalents come from the repository and the public routes, not from a signed-in session.

Status words: **Live** means a working Shanah path exists. **Partial** means the job is only partly covered. **Missing** means there is no equivalent. **Do not copy** means the reference feature should not be imported.

## Campuses on record

`src/lib/site.ts` exports three campuses. No other campus id was found, and none is marked as a future location.

| Record | Kind | What the record actually contains |
| --- | --- | --- |
| `colorado` | Physical congregation | Shanah City, Aurora. Street address 380 S Potomac Street, Unit 120, Aurora, CO 80012. Coordinates on file. Friday 7:00 PM and Sunday 10:00 AM, America/Denver. Pastor Aps. Zaq Nombre. |
| `accra` | Recorded campus without a street | Shanah City Accra. City Accra, Ghana. Pastor Jozzy Owusu. Friday 7:00 PM and Sunday 10:00 AM GMT. Address text is “email admin@shanahcity.org for directions.” Birthday tools treat `campusId === "accra"` as international. This audit does not invent a street or call the campus future. |
| `online` | Online community | Shanah City Online. Worldwide. Stream Friday and Sunday on Mountain Time. No street. |

Change Church’s Ewing, Westampton, Gwinnett, DeKalb, Atlanta, and Global tabs are their congregations. They are not Shanah campuses.

## Priority legend

1. Belongs in the first public rebuild after this preview is approved.
2. Next, still before a broad member restyle.
3. Later, or only if the pastor asks.
4. Keep the current system. Do not rebuild it to match the reference.

## Core experience

| Reference | Shanah equivalent | Status | Missing | Recommendation | Reuse | Priority | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Homepage hero film, `/` and `/home-alt/` | Public homepage still photograph | Partial | Configurable photo or muted video, mobile poster, reduced motion | Hero component with those three states. No film plays until a real file is attached. | `src/app/church-site/page.tsx`, approved photos in `public/home/` | 1 | 390 and 1440, reduced-motion still, no horizontal scroll |
| Headline and type ladder | League Spartan and Figtree already load on the public site | Live | ExtraBold comparison and a scripture accent | Keep League Spartan ExtraBold. Montserrat ExtraBold is the alternate on the preview. Cormorant Garamond only for a short scripture line. Do not buy Lemon Milk. | `src/app/church-site/layout.tsx` | 1 | Computed font-family on the preview hero |
| Navy action color | Public buttons use borrowed `#134cd9` | Partial | Navy `#10264A` and gold `#C9A66B` | Replace the borrowed blue on the public site only, after preview approval. | Existing navy and gold tokens | 1 | Button computed color, contrast of white on navy |
| Plan a visit, `/plan-a-visit/` and `/connect/` | `/visit`, `/connect` | Live | Editorial layout, accurate campus distinction | Rebuild the visit page from the preview. Keep the Aurora address. | `site.visitInfo`, `site.address` | 1 | Address matches `site.ts`, Accra has no invented street |
| Service times | `site.serviceTimes` on the public homepage | Live | Editorial row instead of a card | Keep Friday and Sunday copy. | `site.serviceTimes` | 1 | Times match the record |
| We Are Going Home | Building Fund exists as a restricted fund and its own giving page. No campaign page, film, rendering, or published total. | Missing | Flagship section and campaign page | Publish the preview structure with empty slots. Show a figure only after Finance confirms it. | `giving-types` fund `building`, Anedot building page, Finance Building Fund report | 1 | Preview shows no dollar amount. Giving link still opens `/give` |
| Watch / latest sermon, homepage players and `/recent-sermons/` | `/watch`, `/messages`, `/sermons`, `/live`. Public sermon region is an empty block. YouTube id in `liveStream` is empty. | Partial | A real message in that region | Connect the existing media library. Do not embed Change Church videos. | Media hub and sermon routes | 2 | A published message or an honest empty state, not a blank rectangle |
| Events and campus tabs, `/events/` | `/events` and `/calendar` | Partial | Tabs are not needed for one physical list | Keep one Aurora list. Add a filter only if a second physical congregation publishes events. | Event queries already used by the church homepage | 2 | Aurora events render. No invented campus tab |
| Event registration, seasonal landings | Event pages and images exist. No public RSVP flow was found. | Partial | Registration where an event needs it | Add RSVP only for an event that asks for it. Do not clone their seasonal URLs. | Calendar and event records | 3 | A test event can register and cancel without touching giving |
| Age-band ministries | `/ministries` card grid: Worship, Kids and Teens, Men of Legacy, Women, Young Adults, Prayer | Partial | Individual editorial pages | One page template, six entries, existing photographs. | `ministryPhotographs` | 2 | Each ministry has its own title and photo, no shared card chrome |
| Groups, Dream Team, Change Track | `/groups` and group tools inside the app. No public discipleship track. | Partial | A public next-step path | Describe groups and serving in public language. Keep the app tools. Do not copy their track names. | Groups, check-in, worship workspace | 3 | A visitor can find how to ask about a group without a new account type |
| Miracle Wall | Public and member Miracle Wall, moderation, prayer requests | Live | Visual alignment with the new public pages | Restyle later. Do not replace the form or the review step. | Miracle Wall routes | 4 | Submit and moderation still require the current permissions |
| Contact and care forms | `/contact`. Care resources for grief and mental health are not public pages. | Partial | Resource pages only if pastoral staff write them | Do not paste their clinical copy. Contact stays. | Contact route | 3 | Form still delivers to the current inbox |
| Giving, stock and crypto FAQ | `/giving` and `/give`, tithe, offering, Building Fund, Covenant Partners | Live | Their FAQ and their film | Presentation only. No processor, ledger, or statement change. | Anedot pages, Finance workspace | 4 | A giving session still classifies funds the same way |
| Join the church | `/sign-up` | Live | Public editorial intro | Link the new visit page to the current registration. | Auth | 4 | Sign-up still creates one account |
| Pastors, story, beliefs, salvation | `/about`, `leadership` in `site.ts` | Partial | A beliefs page as clear as theirs | Extend About. Do not copy their pastor biographies. | About content and leadership list | 2 | Names match `leadership` |
| Locations index and parking | `/campuses` inside the app. Public site speaks as one Aurora church. | Partial | Public wording that matches the three records | Aurora as the street address. Accra as recorded without a street. Online as the stream. | `campuses` | 1 | The three records appear, and no fourth campus appears |
| Shop | `/shop` | Live | Not a public-homepage priority | Leave it. | Shop | 4 | Unchanged |
| Privacy and terms | `/privacy`, `/terms` | Live | None | Leave them. | Compliance pages | 4 | Unchanged |
| Employment and labor-law pages | No public jobs page | Missing | Not requested | Do not add their hiring pages. | None | 4 | Those URLs are absent |
| Living chat, snow, Amelia, wpDataTables | None of these were verified as Shanah features | Do not copy | None | Do not add a third-party chat or a seasonal canvas. | None | 4 | Production bundle does not gain those scripts |
| Member login on Church Community Builder | Shanah accounts, sessions, and the installed app | Live | A calmer desktop member home | Preview proposes the member home. Do not replace auth. | `AppShell`, `AppSidebar`, profile, giving history | 2 | Sign-in, session cookie, and PWA start URL unchanged |

## Reference URL index

Every sitemap page is in one row. Post-sitemap recaps are one row at the end.

| URLs | Feature row |
| --- | --- |
| `/`, `/home-alt/` | Homepage hero |
| `/plan-a-visit/`, `/connect/`, `/join-change-church/`, `/contact/` | Visit, join, contact |
| `/about/`, `/our-pastors/`, `/our-story/`, `/our-beliefs/`, `/salvation/` | About and beliefs |
| `/locations/`, `/gwinnett/`, `/dekalb/`, `/ewing/`, `/westampton/`, `/global/`, `/gwinnett-parking/` | Locations. Do not create these campuses. |
| `/events/` | Events |
| `/christmas-at-change/`, `/emmanuel/`, `/nye-at-change/`, `/change-at-home/`, `/change-r-us/`, `/change-r-us-confirmation/`, `/easter/`, `/anniversary/`, `/homecoming-ga/`, `/homecoming-nj/`, `/change-fest/`, `/holidays-at-change/`, `/citywide-babyshower/`, `/fathersday-wish/`, `/meats-sweets-community-cookoff/`, `/house-party-cowboy-cookout/`, `/house-party-family-reunion/`, `/readwriterun/`, `/truth-and-fire/`, `/miracle-sunday/` | Seasonal and event landings. Shanah uses its own event records. We Are Going Home is the new flagship, not a copy of these pages. |
| `/nextgen/`, `/change-littlez/`, `/change-kidz/`, `/change-yth/`, `/change-young-adults/`, `/change-college/` | Age-band ministries |
| `/change-groups/`, `/dream-team/`, `/2026-dream-team-manuals/`, `/change-track/`, `/change-track-100/`, `/change-track-200/`, `/change-track-300/`, `/change-track/foundation-base/`, `/change-track/freedom-base/`, `/change-track/leadership-base/`, `/change-track/multiply-base/` | Groups and track |
| `/mademen/`, `/mademen-elite/`, `/changeher-squads/`, `/changeher-book-club/`, `/becoming-her/`, `/marriage/`, `/unbreakable/`, `/flow/` | Men, women, marriage. Shanah already has Men of Legacy, Women’s Ministry, couples, and marriage preparation. |
| `/recent-sermons/`, `/speaking-schedule/`, `/weoutsideseries/`, `/goatedgpt/`, `/we-outside/`, `/outside/` | Watch and teaching |
| `/miracle-wall/`, `/care-forms/`, `/mental-health-resources/`, `/good-grief-resources/`, `/good-grief-handouts/` | Care |
| `/giving/`, `/stock-crypto-faqs/`, `/all-in/`, `/all-in-intent/`, `/allinresources/` | Giving |
| `/hungrynomore/`, `/godbehindbars/`, `/formation/`, `/nyc-collective/`, `/outpour/`, `/fuel/`, `/abovetherim/` | Outreach campaigns that belong to Change Church. Do not recreate them. |
| `/changemart/` | Shop |
| `/employment/`, `/2026-2027-employee-benefit-guide/`, `/federal-applicant-labor-laws/` | Do not copy |
| `/privacy-policy/`, `/terms-of-service/` | Privacy and terms |
| 102 post-sitemap recaps | Same single-post template. Not individually screenshotted. |

## We Are Going Home

The name is reserved for a homepage band and `/design-preview/2027/going-home` until the pastor approves a public URL.

Slots, all empty of invented facts:

- Property photography. Not in `public/`.
- Existing campaign video. Not in `public/`. The synthetic clip under `public/uploads/community/videos/` is a test file and is not used.
- Architectural renderings. None on record.
- Interactive 3D. Not built.
- Fundraising progress. Building Fund contributions exist in Finance. This preview prints no total, goal, or percent.

Giving stays on the current Building Fund page. Finance SMS remains enabled. WhatsApp workflows are not part of this project.
