import type { AppGuidePath } from "./ask-shepherd-guide-links";

/** Maintained, source-backed navigation and procedural documentation. No records or credentials. */
export const APP_GUIDE_CAPABILITIES = ["member","groupManage","reportSubmit","devotionWrite","finance","financeRecord","financeCount","financeCountRead","financeRead","financeReconcile","covenantRead","covenantManage","financeManageTeam","worship","worshipManage","choir","kids","kidsManage","frontliners","frontlinersManage","followup","followupManage","visionOwner","visionMeeting","assignment","couples","comms","admin","media","liveManage","attendance","reportReview","certificates","birthdays"] as const;
export type AppGuideCapability = typeof APP_GUIDE_CAPABILITIES[number];
export type AppGuide = { id: string; workspace: string; title: string; capability: AppGuideCapability; path: AppGuidePath; source: string; phrases: readonly string[]; steps: readonly string[]; note: string };
export const APP_GUIDES: readonly AppGuide[] = [
  {
    "id": "home",
    "workspace": "Member app",
    "title": "Personalize My Shortcuts",
    "capability": "member",
    "path": "/",
    "source": "src/components/home/MyHomeShortcuts.tsx",
    "phrases": [
      "my shortcuts",
      "pin shortcut",
      "unpin shortcut",
      "edit shortcuts",
      "personalize home"
    ],
    "steps": [
      "Sign in and open Home.",
      "In My Shortcuts, select Edit shortcuts.",
      "Find an eligible ministry or page; select Pin or Unpin next to it.",
      "Select Done. Your choices follow your account across devices."
    ],
    "note": "Only currently authorized destinations can be pinned; pinning never grants access."
  },
  {
    "id": "groups",
    "workspace": "Groups and ministries",
    "title": "Find or join a ministry",
    "capability": "member",
    "path": "/groups",
    "source": "src/components/groups/GroupsHub.tsx",
    "phrases": [
      "join a group",
      "join ministry",
      "join a ministry",
      "find a group",
      "my groups",
      "group page",
      "groups workspace",
      "teens group",
      "young adults group",
      "men of legacy",
      "shanah ladies",
      "prayer ministry",
      "ushering ministry"
    ],
    "steps": [
      "Open Groups (Ministries).",
      "Use Discover to find a ministry, or My groups to open a joined group.",
      "Open the group, review its information and choose the available join/request option.",
      "Complete Before You Serve training if prompted; wait for approval if required."
    ],
    "note": "Private groups may require an invitation or approval."
  },
  {
    "id": "group-manage",
    "workspace": "Groups and ministries",
    "title": "Manage a ministry team",
    "capability": "groupManage",
    "path": "/groups",
    "source": "src/components/groups/GroupsHub.tsx",
    "phrases": [
      "manage group",
      "invite members",
      "add members",
      "remove members",
      "group roster",
      "assistant group leader",
      "group leader",
      "group event",
      "group poll"
    ],
    "steps": [
      "Open Groups, then My groups and select your ministry.",
      "Open Manage to review the roster and the actions your role offers.",
      "Use the member or invitation controls to make the intended change; verify the selected account before saving.",
      "Use Events, Calendar or Polls when available for your group."
    ],
    "note": "Assistants and primary leaders have different permissions. Do not promote leaders, remove leadership or publish events unless your actual role permits it."
  },
  {
    "id": "group-report",
    "workspace": "Groups and ministries",
    "title": "Submit a ministry leader report",
    "capability": "reportSubmit",
    "path": "/groups",
    "source": "src/lib/ministry-report-access-server.ts",
    "phrases": [
      "ministry report",
      "monthly leader report",
      "submit report",
      "ministry leader report",
      "monthly ministry report"
    ],
    "steps": [
      "Open Groups and select the ministry you lead.",
      "Open Report if your role and ministry support it.",
      "Choose the reporting month, complete the requested ministry metrics and narrative, and review your submission.",
      "Submit using the report's own control; check the report status and respond to any returned edits."
    ],
    "note": "Use actual figures; not every group is reportable."
  },
  {
    "id": "calendar",
    "workspace": "Calendar and meetings",
    "title": "Find an event and RSVP",
    "capability": "member",
    "path": "/calendar",
    "source": "src/app/calendar/page.tsx",
    "phrases": [
      "church calendar",
      "rsvp",
      "find event",
      "upcoming events",
      "view calendar",
      "event date"
    ],
    "steps": [
      "Open Church Calendar.",
      "Select the date or event from the calendar.",
      "Open the details and RSVP if that option is offered.",
      "Return to the calendar to check updates."
    ],
    "note": ""
  },
  {
    "id": "meetings",
    "workspace": "Calendar and meetings",
    "title": "Open church ministry meetings",
    "capability": "member",
    "path": "/meetings",
    "source": "src/lib/site.ts",
    "phrases": [
      "ministry meetings",
      "shift your morning",
      "shift your evening",
      "meeting link",
      "prayer meeting link"
    ],
    "steps": [
      "Open Ministry Meetings from the app.",
      "Choose the relevant meeting and read its details.",
      "Use the displayed meeting link when it is available."
    ],
    "note": "Only use meeting links intended for you."
  },
  {
    "id": "member-profile",
    "workspace": "Member app",
    "title": "Update your own profile and family",
    "capability": "member",
    "path": "/profile",
    "source": "src/app/profile/page.tsx",
    "phrases": [
      "update profile",
      "edit profile",
      "family tree",
      "my profile",
      "family details",
      "update my phone"
    ],
    "steps": [
      "Open Profile.",
      "Choose the profile or family section relevant to the change.",
      "Review and edit your own information using the displayed fields.",
      "Save and check that the changes appear."
    ],
    "note": "Never enter someone else's information without authorization."
  },
  {
    "id": "theme",
    "workspace": "Member app",
    "title": "Change light or dark mode",
    "capability": "member",
    "path": "/",
    "source": "src/components/home/MyHomeShortcuts.tsx",
    "phrases": [
      "dark mode",
      "light mode",
      "change theme",
      "switch theme"
    ],
    "steps": [
      "Open the app's More menu or theme control.",
      "Select the light or dark theme.",
      "Return to your workspace; the app should use the selected appearance."
    ],
    "note": "If the setting is not visible, update or refresh the app."
  },
  {
    "id": "messages",
    "workspace": "Member app",
    "title": "Use private messages",
    "capability": "member",
    "path": "/messages",
    "source": "src/lib/site.ts",
    "phrases": [
      "private message",
      "direct message",
      "send message",
      "member chat",
      "open messages"
    ],
    "steps": [
      "Open Messages.",
      "Select the recipient or an existing conversation that you can access.",
      "Write your message, check the recipient, and send only when ready."
    ],
    "note": "Do not include confidential finance, safeguarding or counseling records."
  },
  {
    "id": "community",
    "workspace": "Member app",
    "title": "Use the community and prayer wall",
    "capability": "member",
    "path": "/community",
    "source": "src/lib/site.ts",
    "phrases": [
      "community feed",
      "prayer wall",
      "community post",
      "share testimony",
      "community page"
    ],
    "steps": [
      "Open Community.",
      "Browse the feed or select the relevant prayer/praise area.",
      "Use the available post or response control; review the audience before sharing."
    ],
    "note": "Respect consent and avoid sharing another person's private circumstances."
  },
  {
    "id": "devotions",
    "workspace": "Bible and devotions",
    "title": "Read or listen to daily devotions",
    "capability": "member",
    "path": "/devotions",
    "source": "src/app/devotions/page.tsx",
    "phrases": [
      "read devotion",
      "daily devotion",
      "listen to devotion",
      "find devotion",
      "devotions page"
    ],
    "steps": [
      "Open Devotions.",
      "Select the current or previous devotion from the list.",
      "Read the devotional and use the available audio or response controls."
    ],
    "note": ""
  },
  {
    "id": "bible",
    "workspace": "Bible and devotions",
    "title": "Find Bible and spiritual resources",
    "capability": "member",
    "path": "/spiritual-resources",
    "source": "src/lib/site.ts",
    "phrases": [
      "bible study resources",
      "spiritual resources",
      "read bible",
      "bible resources",
      "fasting guide",
      "prayer guide"
    ],
    "steps": [
      "Open Spiritual Resources or the Bible entry in your app navigation.",
      "Choose the relevant scripture, teaching or prayer resource.",
      "Open the item and use the displayed reading controls."
    ],
    "note": ""
  },
  {
    "id": "devotion-write",
    "workspace": "Bible and devotions",
    "title": "Draft and publish a devotion",
    "capability": "devotionWrite",
    "path": "/admin/devotions",
    "source": "src/lib/devotion-access-server.ts",
    "phrases": [
      "write devotions",
      "publish devotion",
      "create devotion",
      "schedule devotion",
      "devotion writer",
      "draft devotion"
    ],
    "steps": [
      "Open Write Devotions from your app menu.",
      "Create or edit the devotion, including the scripture and content.",
      "Review artwork and audio if included, then set the intended publish date and time.",
      "Review and use the workspace's save or publish controls when approved."
    ],
    "note": "Publishing can notify members; do not publish a test or unapproved devotion."
  },
  {
    "id": "give",
    "workspace": "Member giving",
    "title": "Make a gift",
    "capability": "member",
    "path": "/give",
    "source": "src/lib/site.ts",
    "phrases": [
      "give online",
      "make a donation",
      "make a gift",
      "pay tithe",
      "online giving",
      "member giving"
    ],
    "steps": [
      "Open Give.",
      "Select the intended fund and confirm the amount.",
      "Follow the secure payment flow and review the details before confirming.",
      "Keep the confirmation or receipt for your records."
    ],
    "note": "Ask Shepherd does not process payments or store card/bank information."
  },
  {
    "id": "finance",
    "workspace": "Finance",
    "title": "Open the Finance workspace",
    "capability": "finance",
    "path": "/finance",
    "source": "src/app/finance/[[...section]]/page.tsx",
    "phrases": [
      "finance workspace",
      "finance dashboard",
      "finance page",
      "finance team workspace",
      "use finance",
      "finance app"
    ],
    "steps": [
      "Open Finance Workspace from app navigation (or your available Admin link).",
      "Review the workspace sections visible to your assigned role.",
      "Choose Overview, Activity, Reports, Service Counts, Covenant Partners or another available section for your task.",
      "On a phone use the Finance dock and More to find additional sections."
    ],
    "note": "Finance roles differ: counters, officers, viewers and administrators do not have identical access."
  },
  {
    "id": "finance-record",
    "workspace": "Finance",
    "title": "Record a gift",
    "capability": "financeRecord",
    "path": "/finance/record",
    "source": "src/components/finance-team/FinanceWorkspace.tsx",
    "phrases": [
      "record a gift",
      "record gift",
      "record donation",
      "record offering",
      "record tithe",
      "record individual gift",
      "enter giving"
    ],
    "steps": [
      "Open Finance → Record a gift.",
      "Choose the donor or applicable record type, date and payment method.",
      "Enter the total payment received and allocate the amount to the correct fund or funds.",
      "Review the details and allocation total, then select Save gift only when correct."
    ],
    "note": "Match existing automatically imported giving instead of recording a duplicate."
  },
  {
    "id": "finance-count",
    "workspace": "Finance",
    "title": "Enter and submit a Sunday count",
    "capability": "financeCount",
    "path": "/finance/count",
    "source": "src/components/finance-team/FinanceWorkspace.tsx",
    "phrases": [
      "sunday count",
      "weekly count",
      "count offering",
      "submit count",
      "service count",
      "offering sheet",
      "cash count"
    ],
    "steps": [
      "Open Finance → Service Counts and choose the Sunday count for the correct service.",
      "Enter totals by fund and method. If using the bills and coins count, check that it agrees with cash.",
      "Use Save draft while working.",
      "When the numbers are verified, select Submit count. A separate authorized reviewer handles approval."
    ],
    "note": "Do not submit a sample or duplicate week; do not approve your own count."
  },
  {
    "id": "finance-sheets",
    "workspace": "Finance",
    "title": "Review service counts",
    "capability": "financeCountRead",
    "path": "/finance/sheets",
    "source": "src/components/finance-team/FinanceWorkspace.tsx",
    "phrases": [
      "view service counts",
      "review count sheet",
      "view count sheet",
      "count history",
      "weekly sheets"
    ],
    "steps": [
      "Open Finance → Service Counts.",
      "Choose the service or reporting period.",
      "Review the count's status and totals using your available permissions.",
      "Send discrepancies to the authorized reviewer rather than editing an approved count without authority."
    ],
    "note": ""
  },
  {
    "id": "finance-reports",
    "workspace": "Finance",
    "title": "View financial reports",
    "capability": "financeRead",
    "path": "/finance/reports",
    "source": "src/lib/finance-team/navigation.ts",
    "phrases": [
      "finance reports",
      "giving report",
      "financial report",
      "monthly giving",
      "view giving totals",
      "finance statement",
      "giving totals"
    ],
    "steps": [
      "Open Finance → Reports.",
      "Choose the reporting period and the relevant report or filters.",
      "Review recorded gifts, approved counts and totals for that period.",
      "Use an export or statement option only if your role permits it, and share the result securely."
    ],
    "note": "No financial amounts are retrieved by Ask Shepherd."
  },
  {
    "id": "finance-reconcile",
    "workspace": "Finance",
    "title": "Review processor reconciliation",
    "capability": "financeReconcile",
    "path": "/finance/reconciliation",
    "source": "src/lib/finance-team/navigation.ts",
    "phrases": [
      "processor reconciliation",
      "reconcile deposits",
      "reconcile payment",
      "reconcile transactions",
      "stripe reconciliation",
      "anedot reconciliation",
      "bank reconciliation",
      "finance reconciliation"
    ],
    "steps": [
      "Open Finance → Processor Reconciliation.",
      "Select the relevant date range and review the available processor records.",
      "If preview is permitted, compare gross, refunds, fees, net and matching records; resolve discrepancies before approval.",
      "Only an authorized approver may approve; export or inspect history if your role allows."
    ],
    "note": "Do not create another income record for a payment that already exists."
  },
  {
    "id": "finance-covenant",
    "workspace": "Finance",
    "title": "View Covenant Partners and pending members",
    "capability": "covenantRead",
    "path": "/finance/covenant?tab=partners",
    "source": "src/components/finance-team/CovenantPartners.tsx",
    "phrases": [
      "covenant partners",
      "partner directory",
      "pending commitment",
      "covenant roster",
      "group members finance"
    ],
    "steps": [
      "Open Finance → Covenant Partners.",
      "Open Partner directory.",
      "Review the enrolled partners and the separate Pending commitment list.",
      "Use search and the partnership status filter to locate an eligible member."
    ],
    "note": "Group membership does not constitute a financial commitment. Pending members are not counted in financial totals."
  },
  {
    "id": "finance-enroll",
    "workspace": "Finance",
    "title": "Confirm a Covenant Partner commitment",
    "capability": "covenantManage",
    "path": "/finance/covenant?tab=partners",
    "source": "src/components/finance-team/CovenantPartners.tsx",
    "phrases": [
      "enroll covenant partner",
      "enroll a covenant partner",
      "enroll someone as a covenant partner",
      "confirm commitment",
      "confirm a commitment",
      "activate partnership",
      "enroll someone",
      "covenant enrollment",
      "add covenant partner"
    ],
    "steps": [
      "Open Finance → Covenant Partners → Partner directory.",
      "Find the group member under Pending commitment and select Confirm commitment.",
      "Verify the prefilled member and select Continue. Enter the actual agreed commitment (the amount starts blank).",
      "Review the start date, reminder preferences and consent; no preferences or consent are assumed.",
      "Review the summary, and select Activate partnership only after authorized confirmation of the real commitment."
    ],
    "note": "No member is financially enrolled merely because they join the group."
  },
  {
    "id": "finance-access",
    "workspace": "Finance",
    "title": "Manage Finance team access",
    "capability": "financeManageTeam",
    "path": "/finance/access",
    "source": "src/lib/finance-team/navigation.ts",
    "phrases": [
      "finance team access",
      "finance permission",
      "grant finance access",
      "finance role",
      "assign finance roles"
    ],
    "steps": [
      "Open Finance → Finance Team Access.",
      "Find the correct account and review the current role.",
      "Choose the role or permissions authorized for the person's actual work.",
      "Review before saving; the recipient should sign in with their own account."
    ],
    "note": "Only delegated access administrators or the authorized owner can change Finance access."
  },
  {
    "id": "worship",
    "workspace": "Worship and choir",
    "title": "View the worship planner and your part",
    "capability": "worship",
    "path": "/worship",
    "source": "src/components/worship/WorshipPlannerPanel.tsx",
    "phrases": [
      "worship planner",
      "my part",
      "practice tracks",
      "song library",
      "rehearsal recording",
      "worship schedule",
      "worship workspace"
    ],
    "steps": [
      "Open Worship Planner.",
      "Choose the relevant service; published plans are available to eligible team members.",
      "Open My part for role notes and practice materials, Rehearsals for recordings, or Team calendar for schedule details.",
      "Use the Song library where available."
    ],
    "note": "Draft service plans stay with authorized leaders."
  },
  {
    "id": "worship-publish",
    "workspace": "Worship and choir",
    "title": "Build and publish a service plan",
    "capability": "worshipManage",
    "path": "/worship",
    "source": "src/components/worship/WorshipPlannerPanel.tsx",
    "phrases": [
      "publish setlist",
      "publish set list",
      "create setlist",
      "create set list",
      "build setlist",
      "plan service",
      "service plan",
      "assign singers",
      "worship leader rotation"
    ],
    "steps": [
      "Open Worship Planner → Service plan and choose the service date/time.",
      "Add and order songs, keys, charts and practice notes as applicable.",
      "Assign roles, rehearsal details and upload responsibilities.",
      "Save the draft; review the plan and publish for the team only when ready."
    ],
    "note": "Only worship-plan managers can publish or change assignments."
  },
  {
    "id": "choir",
    "workspace": "Worship and choir",
    "title": "Find choir setlists and your schedule",
    "capability": "choir",
    "path": "/groups/group-choir/my-schedule",
    "source": "src/lib/home-shortcuts.ts",
    "phrases": [
      "choir schedule",
      "my schedule",
      "all set lists",
      "upcoming setlists",
      "upcoming set lists",
      "choir assignments",
      "show past set lists"
    ],
    "steps": [
      "Open Groups → Shanah Worship (Choir) → My Schedule.",
      "Review upcoming published setlists, including services for which you are not assigned.",
      "Open a setlist to see songs and available assignment details.",
      "Use the month selector or past setlists option to view history."
    ],
    "note": "Draft plans and private time-away records are not part of the published setlist roster."
  },
  {
    "id": "choir-calendar",
    "workspace": "Worship and choir",
    "title": "Use the choir worship calendar",
    "capability": "choir",
    "path": "/groups/group-choir/calendar",
    "source": "src/lib/home-shortcuts.ts",
    "phrases": [
      "choir calendar",
      "worship calendar",
      "choir time away",
      "choir days off",
      "setlist calendar"
    ],
    "steps": [
      "Open Groups → Shanah Worship (Choir) → Calendar.",
      "Review upcoming published setlists, then select a date for details.",
      "Use the history or other available schedule filters when you need a different view."
    ],
    "note": "Only view or submit time-away information permitted by the calendar's controls."
  },
  {
    "id": "kids",
    "workspace": "Kids and teens",
    "title": "Use the Kids Ministry workspace",
    "capability": "kids",
    "path": "/kids-ministry",
    "source": "src/components/kids/KidsMinistryPanel.tsx",
    "phrases": [
      "kids ministry workspace",
      "kids dashboard",
      "kids ministry",
      "kids roster",
      "kids check in",
      "child check in",
      "kids pickup",
      "classroom roster",
      "kids attendance"
    ],
    "steps": [
      "Open Kids Ministry and select the correct week and service.",
      "Use Check in, Roster or Classrooms for the assigned service.",
      "Use Pickup only through the authorized workflow and follow the displayed verification requirements.",
      "Escalate missing or mismatched pickup authorization to the designated leader."
    ],
    "note": "Do not bypass pickup verification, disclose child information or use real child details in Ask Shepherd."
  },
  {
    "id": "kids-curriculum",
    "workspace": "Kids and teens",
    "title": "Find Kids curriculum and weekly lessons",
    "capability": "kids",
    "path": "/kids-ministry?tab=curriculum",
    "source": "src/components/kids/KidsMinistryPanel.tsx",
    "phrases": [
      "kids curriculum",
      "kids lessons",
      "weekly lessons",
      "childrens curriculum",
      "children's curriculum",
      "teacher dashboard",
      "lesson plan"
    ],
    "steps": [
      "Open Kids Ministry → Curriculum.",
      "Choose the relevant class, week and curriculum content.",
      "Review the lesson, teaching materials and any linked videos.",
      "Open Weekly lessons for the service-specific lesson plan."
    ],
    "note": "Use only approved curriculum and share with the intended class or teachers."
  },
  {
    "id": "kids-manage",
    "workspace": "Kids and teens",
    "title": "Prepare weekly Kids lessons and team",
    "capability": "kidsManage",
    "path": "/kids-ministry?tab=lessons",
    "source": "src/components/kids/KidsMinistryPanel.tsx",
    "phrases": [
      "publish kids lesson",
      "draft kids lesson",
      "manage kids team",
      "kids leader",
      "kids ministry settings"
    ],
    "steps": [
      "Open Kids Ministry → Weekly lessons or Leader.",
      "Select the correct age group, week or service.",
      "Review or draft the planned lesson and team assignments using the available controls.",
      "Save and publish only the approved lesson; follow the workspace's reporting and safeguarding procedures."
    ],
    "note": "Leadership access does not replace child safeguarding or pickup requirements."
  },
  {
    "id": "teens",
    "workspace": "Kids and teens",
    "title": "Find the Teens ministry",
    "capability": "member",
    "path": "/groups",
    "source": "src/lib/church-groups.ts",
    "phrases": [
      "teens curriculum",
      "teens ministry",
      "teen ministry",
      "teens lesson",
      "youth curriculum",
      "shanah teens"
    ],
    "steps": [
      "Open Groups → My groups or Discover.",
      "Choose Teens and complete the membership process if needed.",
      "Open the curriculum, resources or shared lesson link visible to your approved account.",
      "If the curriculum is not visible, ask the Teens leader to share the authorized link."
    ],
    "note": "Do not assume that a public group or a link grants teacher access."
  },
  {
    "id": "frontliners",
    "workspace": "FrontLiners",
    "title": "Check in and view usher or greeter schedules",
    "capability": "frontliners",
    "path": "/frontliners",
    "source": "src/app/frontliners/page.tsx",
    "phrases": [
      "frontliners",
      "front liners",
      "usher schedule",
      "greeter schedule",
      "volunteer arrival",
      "frontliner check in",
      "ushering schedule"
    ],
    "steps": [
      "Open FrontLiners and select the Sunday service date/time.",
      "Use the arrival or check-in control for your own attendance.",
      "Review the available usher and greeter schedule for the selected service."
    ],
    "note": "Choir uses Worship, and Media uses Photos and Live."
  },
  {
    "id": "frontliners-manage",
    "workspace": "FrontLiners",
    "title": "Manage service team assignments",
    "capability": "frontlinersManage",
    "path": "/frontliners",
    "source": "src/lib/frontliners-access-server.ts",
    "phrases": [
      "publish usher schedule",
      "manage frontliners",
      "assign ushers",
      "assign greeters",
      "frontliners leader"
    ],
    "steps": [
      "Open FrontLiners and choose the service.",
      "Review the team and assignments in the scheduling controls available to leaders.",
      "Assign the available volunteers to the correct roles, review the schedule and publish when ready."
    ],
    "note": "Only manage the service and team for which you have authorization."
  },
  {
    "id": "followup",
    "workspace": "Follow-Up",
    "title": "Work the assigned guest follow-up queue",
    "capability": "followup",
    "path": "/follow-up/guests",
    "source": "src/app/follow-up/layout.tsx",
    "phrases": [
      "follow up workspace",
      "follow-up workspace",
      "follow up ministry",
      "follow-up ministry",
      "guest queue",
      "visitor follow up",
      "guest follow-up",
      "guest care",
      "guest directory"
    ],
    "steps": [
      "Open Follow-Up Ministry → Guests.",
      "Use the guest queue and any assignments or callbacks visible to your account.",
      "Open the relevant guest record, review the approved contact information and record the appropriate contact status.",
      "Check the next action or callback in the workspace."
    ],
    "note": "Guest details are confidential. Do not paste names, numbers or private notes into Ask Shepherd."
  },
  {
    "id": "followup-manage",
    "workspace": "Follow-Up",
    "title": "Manage follow-up assignments and reports",
    "capability": "followupManage",
    "path": "/follow-up/assignments",
    "source": "src/lib/follow-up-access-server.ts",
    "phrases": [
      "assign guest",
      "guest assignment",
      "follow up assignments",
      "follow-up assignments",
      "follow up team",
      "follow-up leader"
    ],
    "steps": [
      "Open Follow-Up Ministry → Assignments.",
      "Review unassigned or assigned work shown to you.",
      "Use the assignment controls for the appropriate approved teammate.",
      "Review outstanding callbacks and available team reports."
    ],
    "note": "Only assign according to the ministry's authority and confidentiality rules."
  },
  {
    "id": "vision-review",
    "workspace": "Vision and leadership",
    "title": "Review a shared ministry vision",
    "capability": "member",
    "path": "/leadership/vision",
    "source": "src/components/vision/VisionCenterHub.tsx",
    "phrases": [
      "vision center",
      "review vision",
      "read vision proposal",
      "submit vision feedback",
      "vision feedback",
      "ministry vision",
      "vision plan",
      "vision review"
    ],
    "steps": [
      "Sign in with the exact account invited to the ministry proposal.",
      "Open Vision Center → Visions and select the proposal visible to you.",
      "Read the complete document, then use the feedback/review area at the end to submit a complete response.",
      "Use My responsibilities or the ministry workspace for assigned work."
    ],
    "note": "If no proposal appears, ask the Senior Pastor to confirm the invitation; do not use another person's account."
  },
  {
    "id": "vision-share",
    "workspace": "Vision and leadership",
    "title": "Share a proposal and review leadership feedback",
    "capability": "visionOwner",
    "path": "/leadership/vision",
    "source": "src/components/vision/VisionCenterHub.tsx",
    "phrases": [
      "share vision",
      "invite vision reviewers",
      "approve vision",
      "pastor feedback inbox",
      "leadership feedback",
      "review leader feedback"
    ],
    "steps": [
      "Open Vision Center and choose the intended ministry proposal.",
      "Use Share Vision; select the exact reviewer accounts and review the scope before inviting.",
      "Open Feedback to review submitted suggestions grouped by proposal.",
      "Use the available decision and response controls to record a pastoral decision."
    ],
    "note": "Sharing is invitation-first. Do not publish or share confidential proposal content without approval."
  },
  {
    "id": "vision-workspaces",
    "workspace": "Vision and leadership",
    "title": "Track ministry objectives and responsibilities",
    "capability": "member",
    "path": "/leadership/vision/workspaces",
    "source": "src/app/leadership/vision/workspaces/page.tsx",
    "phrases": [
      "ministry workspaces",
      "department workspace",
      "vision accountability",
      "my responsibilities",
      "ministry objective",
      "vision tasks",
      "quarter report",
      "support request"
    ],
    "steps": [
      "Open Vision Center → Ministry workspaces.",
      "Choose the ministry assigned to your account.",
      "Review objectives, tasks, due dates, quarter reports and support requests visible to you.",
      "Update your own assigned work using the available controls."
    ],
    "note": "Access is limited to actual assignments or owner oversight."
  },
  {
    "id": "vision-meeting",
    "workspace": "Vision and leadership",
    "title": "Open the private Meeting Library",
    "capability": "visionMeeting",
    "path": "/leadership/vision/recordings",
    "source": "src/app/leadership/vision/recordings/page.tsx",
    "phrases": [
      "meeting library",
      "meeting intelligence",
      "meeting minutes",
      "meeting recordings",
      "meeting import",
      "meeting action steps"
    ],
    "steps": [
      "Open Vision Center → Meetings & action steps or the Meeting Library.",
      "Choose the meeting visible to your account, or the authorized import workflow.",
      "Review the meeting's approved notes and assigned actions.",
      "If AI processing or an import option is disabled, follow the approved manual process; do not bypass the gate."
    ],
    "note": "Meeting access is specific to assigned participants and authorized pastoral oversight; no transcripts are retrieved by this guide."
  },
  {
    "id": "marriage",
    "workspace": "Marriage and couples",
    "title": "Use the marriage counseling journey",
    "capability": "member",
    "path": "/marriage",
    "source": "src/components/marriage/MarriageCounselingHub.tsx",
    "phrases": [
      "marriage counseling",
      "premarital counseling",
      "marriage journey",
      "before we say i do",
      "marriage module",
      "marriage homework",
      "marriage consent"
    ],
    "steps": [
      "Open Marriage & Relationships.",
      "Sign in and use Join or the available invitation pathway if you have not started a journey.",
      "Read and complete the applicable consent step before beginning.",
      "Open your assigned modules, homework or journal; use the hub for progress and feedback."
    ],
    "note": "Private answers and counseling records remain in the authorized journey; this guide does not provide counseling."
  },
  {
    "id": "counselor",
    "workspace": "Marriage and couples",
    "title": "Find your counselor workspace",
    "capability": "member",
    "path": "/marriage",
    "source": "src/components/marriage/MarriageCounselingHub.tsx",
    "phrases": [
      "counselor workspace",
      "assigned counseling case",
      "counselor dashboard"
    ],
    "steps": [
      "Open Marriage & Relationships.",
      "If you are an assigned counselor, use the Counselor workspace link shown in the hub.",
      "Open only the case assigned to you and use the documented review or homework controls.",
      "For unavailable cases, ask the designated pastoral overseer to verify your assignment."
    ],
    "note": "This link opens the general hub only. It cannot grant case access; designated pastoral counselors are not licensed professional counselors."
  },
  {
    "id": "counselor-assign",
    "workspace": "Marriage and couples",
    "title": "Request counselor assignments",
    "capability": "assignment",
    "path": "/marriage/admin/counselor-assignments",
    "source": "src/lib/marriage-counselor-assignment-nav-access.ts",
    "phrases": [
      "counselor assignment",
      "assign counselor",
      "request counselor",
      "counselor assignments"
    ],
    "steps": [
      "Open Counselor assignments from your authorized app navigation.",
      "Review the permitted request or assignment controls.",
      "Use the correct participant journey and counselor assignment information.",
      "Submit the request for authorized Senior Pastor approval when required."
    ],
    "note": "Do not view or disclose cases outside assigned authority."
  },
  {
    "id": "couples",
    "workspace": "Marriage and couples",
    "title": "Use the Power Couples hub",
    "capability": "couples",
    "path": "/couples",
    "source": "src/app/couples/page.tsx",
    "phrases": [
      "power couples",
      "couples hub",
      "couple link",
      "couples resources",
      "marriage growth"
    ],
    "steps": [
      "Open Power Couples from your app navigation.",
      "Use the group hub and marriage resources available to your account.",
      "For partner-linked features, follow the invitation and accepted link workflow.",
      "Use the private couple space only for its intended participants."
    ],
    "note": "Access to a group or ministry role does not grant access to a couple's private answers."
  },
  {
    "id": "comms-request",
    "workspace": "Communications",
    "title": "Request ministry publicity",
    "capability": "member",
    "path": "/comms/request",
    "source": "public/training/comms-team.html",
    "phrases": [
      "comms request",
      "publicity request",
      "request graphics",
      "request announcement",
      "ministry publicity"
    ],
    "steps": [
      "Open Profile → Comms request.",
      "Describe the intended ministry initiative, audience, requested channel and date.",
      "Review and submit the request.",
      "Return to your own requests to follow the status."
    ],
    "note": "A request does not publish anything or guarantee approval."
  },
  {
    "id": "comms",
    "workspace": "Communications",
    "title": "Prepare and review communications",
    "capability": "comms",
    "path": "/admin/communications",
    "source": "src/app/admin/communications/page.tsx",
    "phrases": [
      "communications center",
      "communications workspace",
      "send church sms",
      "sms campaign",
      "whatsapp workspace",
      "bulk messaging",
      "church text"
    ],
    "steps": [
      "Open Communications Center.",
      "Choose the appropriate draft, template or channel available to your role.",
      "Review the audience, consent, message content and estimated sending details.",
      "Submit for approval or send only through the controls actually enabled and authorized."
    ],
    "note": "No consent, sending flags, approvals or spending limits may be bypassed. Ask Shepherd never sends messages."
  },
  {
    "id": "comms-admin",
    "workspace": "Communications",
    "title": "Manage the church publicity calendar",
    "capability": "admin",
    "path": "/admin/comms",
    "source": "public/training/comms-team.html",
    "phrases": [
      "comms calendar",
      "approve comms request",
      "schedule publicity",
      "promote announcement"
    ],
    "steps": [
      "Open Admin → Comms.",
      "Review ministry requests and choose the calendar week or channel.",
      "Use the approved review and scheduling controls.",
      "Promote finished content to the app only after it has been approved."
    ],
    "note": "Publications may notify members; do not publish test content."
  },
  {
    "id": "media",
    "workspace": "Media and streaming",
    "title": "Upload photos and manage visibility",
    "capability": "media",
    "path": "/photos",
    "source": "public/training/media-team.html",
    "phrases": [
      "upload photo",
      "upload photos",
      "media team",
      "gallery upload",
      "photo visibility"
    ],
    "steps": [
      "Open Photos → Upload.",
      "Choose approved media and the intended public or members-only visibility.",
      "Review imagery, permissions and the selected audience.",
      "Upload only approved church media."
    ],
    "note": "Respect photo and child-image consent."
  },
  {
    "id": "live",
    "workspace": "Media and streaming",
    "title": "Manage live stream preparations",
    "capability": "liveManage",
    "path": "/live",
    "source": "src/lib/gallery-access-server.ts",
    "phrases": [
      "manage livestream",
      "schedule live stream",
      "go live",
      "live stream setup",
      "publish livestream"
    ],
    "steps": [
      "Open Live using your approved Media Team account.",
      "Review the livestream configuration and schedule controls visible to you.",
      "Verify the correct service, approved destination and media readiness.",
      "Make the stream live or notify viewers only when authorized."
    ],
    "note": "No live stream or notifications are triggered by Ask Shepherd."
  },
  {
    "id": "admin",
    "workspace": "Administration",
    "title": "Open the administrative portal",
    "capability": "admin",
    "path": "/admin",
    "source": "src/components/admin/AdminPortalHome.tsx",
    "phrases": [
      "admin portal",
      "admin workspace",
      "administration workspace",
      "manage church app",
      "manage member",
      "admin group"
    ],
    "steps": [
      "Open Admin from app navigation or Profile.",
      "Choose the authorized section (People, Approvals, Comms, Calendar-related tools or Reports).",
      "Use that screen's own controls, verify the intended account or content, then review before saving."
    ],
    "note": "Admin status does not automatically grant Finance, counseling or other restricted role permissions."
  },
  {
    "id": "admin-people",
    "workspace": "Administration",
    "title": "Manage people and membership requests",
    "capability": "admin",
    "path": "/admin/people",
    "source": "src/lib/admin-portal-links.ts",
    "phrases": [
      "member directory",
      "manage people",
      "edit member",
      "people directory",
      "member approvals",
      "approve membership",
      "join requests"
    ],
    "steps": [
      "Open Admin → People for the member directory, or Admin → Approvals for membership requests.",
      "Find the exact account or request.",
      "Review the record and the requested change, then use the permitted update or approval control.",
      "Confirm the result in the workspace."
    ],
    "note": "Never share directory records or grant permissions without approval."
  },
  {
    "id": "admin-attendance",
    "workspace": "Administration",
    "title": "Review church attendance",
    "capability": "attendance",
    "path": "/admin/attendance",
    "source": "src/lib/admin-portal-links.ts",
    "phrases": [
      "attendance report",
      "admin attendance",
      "manual attendance",
      "service attendance",
      "review attendance"
    ],
    "steps": [
      "Open Admin → Attendance.",
      "Select the service or reporting date.",
      "Review check-in counts and permitted manual entries.",
      "Use the actual records and authorized controls to correct a verified discrepancy."
    ],
    "note": "Avoid duplicate attendance entries and never expose individual attendance to unauthorized users."
  },
  {
    "id": "admin-reports",
    "workspace": "Administration",
    "title": "Review leader reports",
    "capability": "reportReview",
    "path": "/admin/reports",
    "source": "src/lib/admin-portal-links.ts",
    "phrases": [
      "review leader reports",
      "review ministry reports",
      "pastor dashboard",
      "pastoral reports",
      "missing ministry reports"
    ],
    "steps": [
      "Open Admin → Reports.",
      "Choose Leader reports and the relevant period.",
      "Open a report available to your role and review its contents.",
      "Add reviewer notes and mark reviewed or return for edits using the available controls."
    ],
    "note": "Pastoral review authority is separate from general Admin and Finance permissions."
  },
  {
    "id": "admin-certificates",
    "workspace": "Administration",
    "title": "Manage dedication certificates",
    "capability": "certificates",
    "path": "/admin/certificates",
    "source": "src/lib/admin-portal-links.ts",
    "phrases": [
      "baby dedication certificate",
      "certificate workspace",
      "print certificate",
      "manage certificates"
    ],
    "steps": [
      "Open Admin → Certificates.",
      "Choose the intended certificate workflow and verify authorized details.",
      "Review the preview and print settings.",
      "Save or print only the verified certificate."
    ],
    "note": "Certificate history is private."
  },
  {
    "id": "admin-birthdays",
    "workspace": "Administration",
    "title": "Manage birthday celebrations",
    "capability": "birthdays",
    "path": "/admin/birthdays",
    "source": "src/lib/admin-portal-links.ts",
    "phrases": [
      "birthday celebration center",
      "birthday workspace",
      "manage birthdays",
      "birthday publishing"
    ],
    "steps": [
      "Open Admin → Birthday Celebration Center.",
      "Review the date and eligible records shown to you.",
      "Use the office-entry or review controls as authorized.",
      "Review publishing status before releasing any celebration."
    ],
    "note": "Respect birthday privacy and held publishing."
  },
  {
    "id": "admin-announcements",
    "workspace": "Administration",
    "title": "Manage weekly announcements",
    "capability": "admin",
    "path": "/calendar#weekly-announcements",
    "source": "src/lib/admin-portal-links.ts",
    "phrases": [
      "weekly announcement",
      "church bulletin",
      "publish announcement",
      "manage announcements"
    ],
    "steps": [
      "Open Admin → Manage Weekly Announcements.",
      "Choose the intended week and review the bulletin content.",
      "Draft or edit the announcements, verify dates and links.",
      "Publish only the approved bulletin to its intended audience."
    ],
    "note": "Publication can affect the app and website."
  },
  {
    "id": "training",
    "workspace": "Training",
    "title": "Find printable app training guides",
    "capability": "member",
    "path": "/training",
    "source": "src/app/training/page.tsx",
    "phrases": [
      "training handout",
      "app training",
      "training guide",
      "user manual",
      "app manual",
      "help guide"
    ],
    "steps": [
      "Open Leader training handouts.",
      "Select the handout for the applicable ministry or role.",
      "Use Print → Save as PDF if you need a copy.",
      "Check current workspace controls if an older handout differs from the app."
    ],
    "note": "Current workspace permissions and features take priority over older handouts."
  }
];

const normalize = (text: string) => " " + text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim() + " ";
function score(question: string, guide: AppGuide) {
  return Math.max(0, ...guide.phrases.map(phrase => {
    const term = normalize(phrase);
    return question.includes(term) ? term.trim().split(" ").length * 20 + term.length : 0;
  }));
}
export function matchAppGuides(message: string): AppGuide[] {
  const question = normalize(message);
  const matches = APP_GUIDES.map(guide => ({ guide, score: score(question, guide) })).filter(item => item.score > 0);
  const high = Math.max(0, ...matches.map(item => item.score));
  return matches.filter(item => item.score === high).map(item => item.guide);
}

/** Explicit Topic always wins. Natural-language app instructions also work in General.
 * Do not steal ordinary pastoral questions just because they mention a ministry.
 */
export function isAppGuideRequest(message: string, category: string): boolean {
  if (category === "app-guide") return true;
  const q = normalize(message);
  const intent = /\b(where (do|can|is|are)|walk me through|show me|steps to|step by step|instructions for|guide (to|for)|(?:how (?:do|can|should|would) (?:i|we|you)|how to|help me) (?:use|find|open|record|enroll|navigate|publish|submit|view|change|pin|unpin|edit|join|add|remove|assign|confirm|activate|check|upload|schedule|review|manage|create|approve|read|listen|share|request|track|enter|reconcile|switch|access|update|print|make|send|draft|complete|see))\b/.test(q);
  return intent && (matchAppGuides(message).length > 0 || /\b(app|workspace|dashboard|navigation)\b/.test(q));
}

export function renderAppGuide(guide: AppGuide): string {
  return ["## " + guide.title, ...guide.steps.map((step, i) => (i+1) + ". " + step), guide.note ? "**Important:** " + guide.note : "", "[Open " + guide.workspace + "](" + guide.path + ")"].filter(Boolean).join("\n\n");
}

/** Generate solely from approved text. Match before permission filtering so an
 * unauthorized request cannot silently fall back to a different privileged guide.
 * Re-resolve permissions on every turn; history never grants access.
 */
export function answerAppGuide(message: string, capabilities: ReadonlySet<AppGuideCapability>, financeOnly = false): string {
  const matching = matchAppGuides(message);
  if (matching.length) {
    const allowed = matching.filter(guide => (!financeOnly || guide.workspace === "Finance") && capabilities.has(guide.capability));
    if (!allowed.length) return "That workflow requires additional workspace permission. Open your app navigation to see the tools available to your account, or ask the designated ministry lead to review your access. Ask Shepherd cannot grant access or retrieve private records.";
    if (allowed.length === 1) return renderAppGuide(allowed[0]);
    return "## Which task do you mean?\n\n" + allowed.map(guide => "- " + guide.title + " — ask about **" + guide.phrases[0] + "**.").join("\n");
  }
  if (financeOnly) {
    const available = APP_GUIDES.filter(guide => guide.workspace === "Finance" && capabilities.has(guide.capability));
    return "## Finance app guide\n\nAsk about a specific Finance task. I only provide reviewed instructions for your current Finance Team permissions.\n\n" + available.map(guide => "- " + guide.title).join("\n");
  }
  const available = [...new Set(APP_GUIDES.filter(guide => capabilities.has(guide.capability)).map(guide => guide.workspace))];
  return "## Shanah City app guide\n\nAsk me about a specific task, for example editing My Shortcuts or joining a group. I only use reviewed app instructions, so I won't guess when a workflow is not documented.\n\nAvailable guide areas:\n" + available.map(name => "- " + name).join("\n") + "\n\nTell me which workspace and what you want to do.";
}
