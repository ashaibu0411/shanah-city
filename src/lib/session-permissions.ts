import { getAdminPermissions } from "@/lib/admin-access-server";
import { getDevotionWritePermissions } from "@/lib/devotion-access-server";
import { getFinancePermissions } from "@/lib/finance-access-server";
import { userCanOpenFinanceWorkspace } from "@/lib/finance-team/access-server";
import { getFollowUpPermissions } from "@/lib/follow-up-access-server";
import {
  canManageGuestSubmissions,
  getFrontLinersPermissions,
} from "@/lib/frontliners-access-server";
import { getGalleryUploadPermissions } from "@/lib/gallery-access-server";
import { getWorshipPermissions } from "@/lib/worship-access-server";
import { getKidsMinistryPermissions } from "@/lib/kids-access-server";
import { getMinistryReportPermissions } from "@/lib/ministry-report-access-server";
import { canAccessCouplesHubNav } from "@/lib/couples-hub-server";
import { canAccessMarriageCounselorAssignmentsNav } from "@/lib/marriage-counselor-assignment-nav-access";
import { getTemperamentShepherdingHubPermissions } from "@/lib/temperament-shepherding-access-server";
import { getAskShepherdSessionPermission } from "@/lib/ask-shepherd-access-server";
import { canModerateMiracleWall } from "@/lib/miracle-wall-access-server";
import { userCanOpenAttendanceAdmin } from "@/lib/attendance-access-server";
import { canManageBirthdays } from "@/lib/birthday-server";
import { canManageCertificates } from "@/lib/certificates/access-server";
import type { PublicMember } from "@/lib/auth-types";

const defaultPermissions = {
  canUploadGallery: false,
  canManageLiveStream: false,
  canWriteDevotions: false,
  canManageAdmin: false,
  canAccessFinance: false,
  canAccessFinanceTeam: false,
  canAccessWorshipPlanner: false,
  canManageWorshipPlan: false,
  canAccessFrontLiners: false,
  canManageFrontLiners: false,
  canAccessFollowUp: false,
  canManageFollowUp: false,
  canManageGuestSubmissions: false,
  canAccessKidsMinistry: false,
  canManageKidsMinistry: false,
  canSubmitMinistryReports: false,
  canShowLeaderReportHomeBanner: false,
  canReviewMinistryReports: false,
  canSeeGuestHomeBanner: false,
  canAccessCouplesHub: false,
  canAccessMarriageCounselorAssignments: false,
  canAccessTemperamentShepherdingHub: false,
  canAccessAskShepherd: false,
  canModerateMiracleWall: false,
  canManageAttendance: false,
  canManageCertificates: false,
  canManageBirthdays: false,
};

export async function getSessionPermissions(user: PublicMember | null) {
  if (!user) {
    return defaultPermissions;
  }

  const [
    gallery,
    devotion,
    admin,
    finance,
    financeTeam,
    worship,
    frontliners,
    followUp,
    kids,
    ministryReports,
    guestQueue,
    couplesHub,
    marriageCounselorAssignments,
    temperamentHub,
    askShepherd,
    moderateMiracleWall,
    attendanceAdmin,
    certificates,
    birthdays,
  ] = await Promise.all([
    getGalleryUploadPermissions(user),
    getDevotionWritePermissions(user),
    getAdminPermissions(user),
    getFinancePermissions(user),
    userCanOpenFinanceWorkspace(user),
    getWorshipPermissions(user),
    getFrontLinersPermissions(user),
    getFollowUpPermissions(user),
    getKidsMinistryPermissions(user),
    getMinistryReportPermissions(user),
    canManageGuestSubmissions(user),
    canAccessCouplesHubNav(user),
    canAccessMarriageCounselorAssignmentsNav(user),
    getTemperamentShepherdingHubPermissions(user),
    getAskShepherdSessionPermission(user),
    canModerateMiracleWall(user),
    userCanOpenAttendanceAdmin(user),
    canManageCertificates(user),
    canManageBirthdays(user),
  ]);

  return {
    ...gallery,
    ...devotion,
    ...admin,
    ...finance,
    canAccessFinanceTeam: financeTeam,
    ...worship,
    ...frontliners,
    ...followUp,
    ...kids,
    canManageGuestSubmissions: guestQueue,
    canSubmitMinistryReports: ministryReports.canSubmitMinistryReports,
    canShowLeaderReportHomeBanner: ministryReports.canShowLeaderReportHomeBanner,
    canReviewMinistryReports: ministryReports.canReviewMinistryReports,
    canSeeGuestHomeBanner: followUp.canSeeGuestHomeBanner,
    canAccessCouplesHub: couplesHub,
    canAccessMarriageCounselorAssignments: marriageCounselorAssignments,
    ...temperamentHub,
    ...askShepherd,
    canModerateMiracleWall: moderateMiracleWall,
    canManageAttendance: attendanceAdmin,
    canManageCertificates: certificates,
    canManageBirthdays: birthdays,
  };
}
