# Private ministry workspaces — foundation

The Vision Center adds a shared department directory and a per-ministry action overview, using existing 2027 VisionPlan, VisionAssignment and VisionMilestone data. No new database migration, data seeding, permission changes, messaging or integrations are required. The Senior Pastor sees all existing plans; assigned reviewers see only their own plans and assigned tasks. Unconfigured ministries appear only to the Pastor and are not automatically created. Existing task management remains the only mutation path and requires approved visions.

## Design
Restrained stone/ivory/charcoal and muted gold, inherited application typography, compact rows, accessible focus, actual task metrics, and light/dark scoped styles. Completion is not a ministry growth metric. Shanah Cares is limited to ordinary ministry initiatives here; confidential care case management requires separate access policy and is not included.

## QA before release
Run the workspace helper test (npx tsx scripts/vision-department-workspace.test.ts), build, required CI, and authenticated browser checks in isolated staging for Pastor, assigned leader, and unrelated member. Verify exact plan and discussion links, approved milestone link, missing-plan denial, no other assignee data, no case details, phone/desktop light/dark screenshots, and real counts. Merge main after preceding Vision releases before final verification. No production data mutations for testing.

The dedicated Shanah Cares group route uses a separate aggregate-only community-impact workspace. Existing Cares Vision workspace records remain Senior Pastor-only; the new route neither reads nor changes those records. Refer to ministry-performance.md for authorization and reporting scope.
