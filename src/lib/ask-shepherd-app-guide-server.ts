import type { PublicMember } from "@/lib/auth-types";
import { APP_GUIDES, matchAppGuides, answerAppGuide, type AppGuideCapability } from "@/lib/ask-shepherd-app-guide";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getGroups } from "@/lib/group-server";
import { isGroupMember, isGroupLeaderOrAssistant } from "@/lib/group-admin-utils";
import { memberHasFullGroupAccess } from "@/lib/ministry-readiness-server";
import { getFinanceActor, actorAllows } from "@/lib/finance-team/access-server";
import { canOpenFinanceWorkspace, financeSectionAllowed } from "@/lib/finance-team/roles";
import { getWorshipPermissions } from "@/lib/worship-access-server";
import { getKidsMinistryPermissions } from "@/lib/kids-access-server";
import { getFrontLinersPermissions } from "@/lib/frontliners-access-server";
import { getFollowUpPermissions } from "@/lib/follow-up-access-server";
import { canSubmitMinistryReports, canReviewMinistryReports } from "@/lib/ministry-report-access-server";
import { getPastoralRoleAssignments } from "@/lib/pastoral-roles-server";
import { visionAccessibleMinistries } from "@/lib/vision-workspace-access";
import { canAccessCouplesHubNav } from "@/lib/couples-hub-server";
import { canAccessMarriageCounselorAssignmentsNav } from "@/lib/marriage-counselor-assignment-nav-access";
import { loadCommunicationsAccess } from "@/lib/communications/server";
import { getGalleryUploadPermissions } from "@/lib/gallery-access-server";
import { canWriteDevotions } from "@/lib/devotion-access-server";
import { userCanOpenAttendanceAdmin } from "@/lib/attendance-access-server";
import { canManageCertificates } from "@/lib/certificates/access-server";
import { canManageBirthdays } from "@/lib/birthday-server";

/** Evaluate only relevant guide permissions, server-side, from the signed-in user.
 * No private record payloads, names, IDs, or authorization state go to a provider.
 * A failed permission service is treated as unavailable, not permission granted.
 */
export async function resolveAppGuideCapabilities(user: PublicMember, message: string, financeOnly = false): Promise<Set<AppGuideCapability>> {
  const matching = matchAppGuides(message);
  const wanted = new Set((matching.length ? matching : APP_GUIDES).filter(guide => !financeOnly || guide.workspace === "Finance").map(guide => guide.capability));
  const granted = new Set<AppGuideCapability>(financeOnly ? [] : ["member"]);
  const grant = (key: AppGuideCapability, allowed: boolean) => { if (wanted.has(key) && allowed) granted.add(key); };
  const tasks: Promise<void>[] = [];
  function check(keys: AppGuideCapability[], run: () => Promise<void>) {
    if (keys.some(key => wanted.has(key))) tasks.push(Promise.resolve().then(run).catch(() => {}));
  }
  check(["groupManage"], async () => grant("groupManage", (await getGroups()).some(group => isGroupMember(group, user.id) && isGroupLeaderOrAssistant(group, user.id))));
  check(["reportSubmit"], async () => grant("reportSubmit", await canSubmitMinistryReports(user)));
  check(["devotionWrite"], async () => grant("devotionWrite", await canWriteDevotions(user)));
  check(["finance","financeRecord","financeCount","financeCountRead","financeRead","financeReconcile","covenantRead","covenantManage","financeManageTeam"], async () => {
    const actor = await getFinanceActor(user);
    if (!actor || !canOpenFinanceWorkspace(actor)) return;
    grant("finance", true);
    grant("financeRecord", actorAllows(actor, "record") && financeSectionAllowed(actor, "record"));
    grant("financeCount", actorAllows(actor, "count") && actorAllows(actor, "submit_count"));
    grant("financeCountRead", actorAllows(actor, "count_read"));
    grant("financeRead", actorAllows(actor, "read"));
    grant("financeReconcile", actorAllows(actor, "reconcile_view"));
    // Require both the page-level gate and the actual action permission. Be conservative for admin-only API access.
    const covenantPage = financeSectionAllowed(actor, "covenant");
    grant("covenantRead", covenantPage && actorAllows(actor, "covenant_read"));
    grant("covenantManage", covenantPage && actorAllows(actor, "covenant_manage"));
    grant("financeManageTeam", actorAllows(actor, "manage_team"));
  });
  check(["worship","worshipManage"], async () => { const p = await getWorshipPermissions(user); grant("worship", p.canAccessWorshipPlanner); grant("worshipManage", p.canAccessWorshipPlanner && p.canManageWorshipPlan); });
  check(["choir"], async () => grant("choir", (await memberHasFullGroupAccess(user.id, "group-choir")).allowed));
  check(["kids","kidsManage"], async () => { const p = await getKidsMinistryPermissions(user); grant("kids", p.canAccessKidsMinistry); grant("kidsManage", p.canAccessKidsMinistry && p.canManageKidsMinistry); });
  check(["frontliners","frontlinersManage"], async () => { const p = await getFrontLinersPermissions(user); grant("frontliners", p.canAccessFrontLiners); grant("frontlinersManage", p.canAccessFrontLiners && p.canManageFrontLiners); });
  check(["followup","followupManage"], async () => { const p = await getFollowUpPermissions(user); grant("followup", p.canAccessFollowUp); grant("followupManage", p.canAccessFollowUp && p.canManageFollowUp); });
  check(["visionOwner","visionMeeting"], async () => {
    const owner = (await getPastoralRoleAssignments()).seniorPastorUserId === user.id;
    grant("visionOwner", owner);
    if (wanted.has("visionMeeting")) grant("visionMeeting", owner || (await visionAccessibleMinistries(user.id, false, { includeCares: false, requirePastoralRole: true })).size > 0);
  });
  check(["assignment"], async () => grant("assignment", await canAccessMarriageCounselorAssignmentsNav(user)));
  check(["couples"], async () => grant("couples", await canAccessCouplesHubNav(user)));
  check(["comms"], async () => grant("comms", (await loadCommunicationsAccess(user.id)).access.allowed));
  check(["admin"], async () => grant("admin", await canManageAsAdmin(user)));
  check(["media","liveManage"], async () => { const p = await getGalleryUploadPermissions(user); grant("media", p.canUploadGallery); grant("liveManage", p.canManageLiveStream); });
  check(["attendance"], async () => grant("attendance", await userCanOpenAttendanceAdmin(user)));
  check(["reportReview"], async () => grant("reportReview", await canReviewMinistryReports(user)));
  check(["certificates"], async () => grant("certificates", await canManageCertificates(user)));
  check(["birthdays"], async () => grant("birthdays", await canManageBirthdays(user)));
  await Promise.all(tasks);
  return granted;
}

export async function getAppGuideAnswer(user: PublicMember, message: string, financeOnly = false) {
  return answerAppGuide(message, await resolveAppGuideCapabilities(user, message, financeOnly), financeOnly);
}
