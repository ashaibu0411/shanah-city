# 12. Member experience audit

Repository audit of the authenticated member website. No account was signed in, and no private dashboard was opened. Admin workspaces stay on their current screens and permissions.

The member site and the installed app share one shell: `AppShell`, `AppSidebar` from 1024px, `MobileNav` below that, and `MobileMoreSheet`. The public site at shanahcity.org does not use this shell. The installed app origin is shanah-city.vercel.app, `start_url` `/`, `display` standalone. That origin must stay independent of shanahcity.org.

## What the member already has

| Area | Where it lives | Finding |
| --- | --- | --- |
| Sign-in | `/sign-in`, `SignInForm` | Email and password, session cookie `shanah_session`, host-only. Working. The preview form does not submit. |
| Registration | `/sign-up` | Working account creation. Do not replace it. |
| Password | `/forgot-password`, `/reset-password` | Working. |
| Home | `/` inside the app shell, premium home | The member home is a mobile-first worship home, not a desktop dashboard. On a wide screen the sidebar is a long icon list beside that same home. |
| Desktop sidebar | `AppSidebar`, `buildAppNavItems` | Home, About, Media, Devotions, Meetings, Community, Groups, Messages, Calendar, Check-in, Photos, Shop, Campuses, Give, Profile, plus Marriage Prep. Role gates add Couples, Miracle Wall moderation, Write Devotions, Worship, Temperament, Ask Shepherd, FrontLiners, Kids, Finance, and Admin. Those role links must remain role-protected. |
| Phone navigation | `premiumV3BottomNavTabs` | Home, Devotions, Media, and More. Messages unread can badge More. |
| Spiritual development | `/devotions`, Bible reader, training | Live. The home does not yet lead with the day’s reading on desktop. |
| Ministry participation | `/groups`, group academy, announcements, calendar | Live inside the app. The public ministries page does not deep-link into a group. |
| Events | `/calendar`, `/meetings`, `/events` | Live. Public RSVP was not found. |
| My Giving | `/give`, `/profile/giving`, `MemberGivingHistory` | Live. Statements and funds stay in Finance. The member home should link here and must not invent a balance. |
| My Family | `MemberProfile` family editor | Live on the profile. There is no `/family` route. |
| My Serving | `/check-in`, volunteer arrival helpers, Kids Ministry for permitted roles, group teams | Split across tools. There is no `/serving` route. |
| Prayer and pastoral care | Miracle Wall submit and join, `/contact` | Live. Ask Shepherd is leadership-only. |
| Community | `/community` | Live, including the current composer and feed. |
| Notifications | Messages, push inbox, feed read state | Live. Quiet hours and SMS consent are separate systems and are not part of this visual project. |
| Profile | `/profile`, birthday month and day, participation, family | Live. Birthday privacy exceptions stay as stored. |
| Account removal | `/delete-account` | Live. Do not weaken it. |

## Desktop gap

The phone home was designed as the primary surface. On a laptop the same tiles sit in a narrow column while the sidebar lists every destination in one weight. The proposed member preview uses a navy list and an editorial reading column so desktop has a hierarchy. It does not add features, totals, or admin links.

Applying that layout to the real shell is a later phase. It has to keep:

- the same routes and permission gates
- Finance, certificates, people, and communications on their current admin screens
- the installed PWA start URL and the host-only session cookie
- Finance SMS enabled and WhatsApp workflows unchanged

## Preview map

| Preview | Address | What it demonstrates |
| --- | --- | --- |
| Member desktop | `/design-preview/2027/member` at 1024px and wider | Navy sidebar, no statistic row |
| Member phone | same URL below 1024px | Home, Devotions, Giving, More |
| Sign-in | `/design-preview/2027/sign-in` | Editorial split. Submit does nothing. Current `/sign-in` remains the real door. |
