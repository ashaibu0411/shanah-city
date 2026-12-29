# 2027 ministry performance pilot

## Purpose

The existing Vision Center remains the source of approved ministry direction, objectives, action steps, leadership assignments, reports, and support requests. The performance pilot supplements these with measured results, not a task-completion percentage or a ranking of ministries. In My Workspaces, the assigned Senior Pastor now has an explicit Senior Pastor Workspace link. The department directory now lists the independent performance trackers and their report coverage and annual activity totals.

The Men of Legacy group workspace links to its performance tracker only for a leader/assistant with a current authorized official group membership and a separate assignment to the 2027 Men of Legacy vision. Training requirements and the existing Vision authorization are retained. The Senior Pastor can set targets and review reports. Generic administrators, other ministry leaders, and Finance roles do not gain access.

## First department: Men of Legacy

- Prayer meetings held and total attendance (monthly average per meeting); proposed annual meeting frequency: 12.
- Breakfast gatherings held and total attendance (monthly average per event); proposed annual frequency: 6.
- Sunday service count and aggregate men's attendance (average per counted service; not unique people).
- Father's Day celebration weekend held and turnout; proposed annual event frequency: 1. Planning milestones remain in the approved Vision's action steps.
- Distinct men engaged in a month, and completed follow-up contacts. Distinct monthly counts must not be summed into unique annual people.

No targets are seeded. Suggested frequencies are placeholders only; attendance targets require pastoral baseline review and explicit saving. Blank actuals mean unknown and zero means measured zero. Reports distinguish draft, submitted and reviewed. Only submitted/reviewed results appear in aggregate outcome totals. Current targets are shown as current-year targets, not historic snapshots or forecasts. A report needs at least one measured result and a summary for submission. Leaders can save drafts, submit, and revise returned reports after approval of the underlying Vision; the Senior Pastor can mark submitted reports reviewed or return them to draft. Reviewed reports are locked. Future months cannot contain actuals. The reporting calendar is America/Denver.

The API uses revision checks and audited transactions to avoid stale overwrites. It accepts only configured numeric fields and bounded operational notes; do not enter names or confidential pastoral/member details. No notification is sent. All reports in this pilot are explicitly entered aggregate counts; no attendance system is treated as authoritative or connected automatically.

## Ministry-specific expansion

The same schema and secure workflow support ten independent 2027 catalogs. Only the assigned Senior Pastor can save targets and review results. Every non-pastoral reporter needs current canonical group membership and leadership, cleared existing training, and a separately assigned approved plan. No new targets or plans are seeded. Existing Men of Legacy field keys are unchanged.

| Ministry | Measures |
| --- | --- |
| Transformed Women | Prayer/discipleship touchpoints, Bible & Brunch, annual conference, outreach, mentoring, new women, Sunday attendance and follow-up |
| Young Adults | Bible study, prayer, fasting cycles, outreach, Flamed Up, annual weekend, mentoring, Sunday attendance and follow-up |
| Shanah Worship | Services, advance setlists, rehearsals, team slot coverage, training, Worship at the Well, new volunteers |
| Shanah Kids | Aggregate children served, classroom readiness, curriculum and volunteer checkpoints, VBS, Kids Sunday, family connections |
| Shanah Teens | Independent teen discipleship, aggregate attendance, prayer, outreach, leadership training and mentoring |
| Power Couples | Prayer, enrichment gatherings, retreat, distinct couples and follow-up; no counseling data |
| Follow-Up Ministry | Consent-eligible same-cohort 48-hour completion rate, aggregate completed contacts, return visits, approved next steps |
| FrontLiners | Services supported, scheduled and covered slots, on-time covered slots, Dream Team trainings and onboarding |

Follow-Up and FrontLiners have new selectable vision keys, with no automatically created content, assignment or approval. The owner must create their 2027 plans explicitly if absent. Kids and Teens are unrelated plans. Prayer and Ushering remain regular groups without their own trackers. Finance, covenant partners, ZNCF and confidential care are excluded. Dedicated Worship/Kids/FrontLiners/Follow-Up pages retain their existing functionality with an authorized performance link.

Targets are proposed measures only; suggestions from existing vision direction are not commitments. All report values are manually supplied, aggregate, and private. Averages require the count and total; rates use the corresponding cohort or slots (numerator may not exceed denominator); zero denominators show Not reported. Annual sums apply to activity counts, never distinct people across months. No automated data import, calendar publication, provider calls, notifications, or new migration. Never enter names, guest contact details, child or family data, safeguarding details or private counseling records in notes.

## Release gates

The initial additive Prisma migration is already deployed. The expansion uses it unchanged. Validate numeric and status policies, isolated synthetic target save/draft/submit/approval and denied cross-role access. Review screenshots for Pastor and leader at mobile and desktop light/dark. No actual reports, real members, live notifications, or production data are used during verification.

## Shanah Cares — privacy-first tenth tracker

A new canonical private official group (`group-shanah-cares`) is registered through existing group provisioning, hidden from signup and requiring approval. No member or leader is automatically enrolled. Authorized current group leaders/assistants must have a separate 2027 Cares Vision assignment and satisfy any existing training gate. The Senior Pastor still sets targets, approves the plan and reviews reports. The existing care Vision draft is unchanged; no plan, event, target, or report is seeded.

The four proposed projects (March Compassion Day, July Family Fun Day, August Back-to-School Blessing and December Christmas of Hope) have separate event and impact counts. Track whole volunteer hours, supply packages, anonymous distinct monthly household/person/volunteer/partner counts, and consent-based contacts. Only additive activity totals are aggregated annually. Proposed dates and target ranges in the existing draft are not activated. Financial approvals and expenditure remain in Finance; the tracker does not ingest payment, donor or beneficiary records.

The Cares leadership homepage links to its numeric-only performance tracker and ordinary volunteer-team/calendar tools. It deliberately returns before querying existing confidential Vision objectives, requests, quarterly reports or tasks, which remain under their existing authorization. Cares performance accepts only configured numeric counts: free-text reports are rejected and any note fields suppressed from responses/UI. The ordinary free-text leader report template is not used for the new group. No confidential case management, counselor access, new role grants, or notifications are introduced. Real rollout requires the Senior Pastor to assign the team leader and separate Vision assignment.
