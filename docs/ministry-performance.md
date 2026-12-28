# 2027 ministry performance pilot

## Purpose

The existing Vision Center remains the source of approved ministry direction, objectives, action steps, leadership assignments, reports, and support requests. The performance pilot supplements these with measured results, not a task-completion percentage or a ranking of ministries. In My Workspaces, the assigned Senior Pastor now has an explicit Senior Pastor Workspace link. The existing department directory shows which ministries have configured outcome tracking and summarizes Men of Legacy monthly report coverage and annual activity totals.

The Men of Legacy group workspace links to its performance tracker only for a leader/assistant with a current authorized official group membership and a separate assignment to the 2027 Men of Legacy vision. Training requirements and the existing Vision authorization are retained. The Senior Pastor can set targets and review reports. Generic administrators, other ministry leaders, and Finance roles do not gain access.

## First department: Men of Legacy

- Prayer meetings held and total attendance (monthly average per meeting); proposed annual meeting frequency: 12.
- Breakfast gatherings held and total attendance (monthly average per event); proposed annual frequency: 6.
- Sunday service count and aggregate men's attendance (average per counted service; not unique people).
- Father's Day celebration weekend held and turnout; proposed annual event frequency: 1. Planning milestones remain in the approved Vision's action steps.
- Distinct men engaged in a month, and completed follow-up contacts. Distinct monthly counts must not be summed into unique annual people.

No targets are seeded. Suggested frequencies are placeholders only; attendance targets require pastoral baseline review and explicit saving. Blank actuals mean unknown and zero means measured zero. Reports distinguish draft, submitted and reviewed. Only submitted/reviewed results appear in aggregate outcome totals. Current targets are shown as current-year targets, not historic snapshots or forecasts. A report needs at least one measured result and a summary for submission. Leaders can save drafts, submit, and revise returned reports after approval of the underlying Vision; the Senior Pastor can mark submitted reports reviewed or return them to draft. Reviewed reports are locked. Future months cannot contain actuals. The reporting calendar is America/Denver.

The API uses revision checks and audited transactions to avoid stale overwrites. It accepts only configured numeric fields and bounded operational notes; do not enter names or confidential pastoral/member details. No notification is sent. All reports in this pilot are explicitly entered aggregate counts; no attendance system is treated as authoritative or connected automatically.

## Expansion

The additive schema stores independent target and monthly report records per Vision plan. A future rollout can add separate ministry-specific catalogs, tailored units, and authorized aggregate sources after the Senior Pastor approves each department's measures. It must not reuse the men's indicators blindly or expose confidential cases. Existing groups, finance, curriculum, pastoral drafts and permissions are unchanged. Prayer and Ushering remain regular groups without dedicated workspaces.

## Release gates

Apply the additive Prisma migration through the usual pipeline only after review. Validate numeric and status policies, isolated synthetic target save/draft/submit/approval and denied cross-role access. Review screenshots for Pastor and leader at mobile and desktop light/dark. No actual reports, real members, live notifications, or production data are used during verification.
