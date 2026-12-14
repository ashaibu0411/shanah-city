export type AdminPortalPermissions = {
  canManageAdmin: boolean;
  canReviewMinistryReports: boolean;
  canAccessFinance: boolean;
  canAccessFinanceTeam?: boolean;
  canAccessMarriageCounselorAssignments?: boolean;
  canManageAttendance?: boolean;
  canManageCertificates?: boolean;
  canManageBirthdays?: boolean;
};

export const ADMIN_PORTAL_LINKS = [
  {
    href: "/leadership/vision",
    label: "2027 Vision Center",
    description: "Private pastoral vision, ministry assignments and leadership review",
    ministryManagementAllowed: true,
  },
  {
    href: "/admin/overview",
    label: "Overview",
    description: "Pastor dashboard",
    pastoralAllowed: true,
  },
  {
    href: "/calendar#weekly-announcements",
    label: "Manage Weekly Announcements",
    description: "Write and publish this week or next week’s church bulletin to the app and website",
    adminOnly: true,
  },
  {
    href: "/admin/couples-content",
    label: "Couples content",
    description: "Library, daily challenges, and marriage devotionals. Private couple answers stay out of this workspace",
    adminOnly: true,
  },
  {
    href: "/admin/communications",
    label: "Communications",
    description: "Prepare SMS, push, email, and WhatsApp messages. Bulk sending and schedules stay off",
    adminOnly: true,
  },
  {
    href: "/admin/comms",
    label: "Comms",
    description: "Calendar and ministry requests",
    adminOnly: true,
  },
  {
    href: "/admin/sermons",
    label: "Sermon Listen",
    description: "YouTube + Listen audio uploads",
    adminOnly: true,
  },
  {
    href: "/admin/approvals",
    label: "Approvals",
    description: "Ministry membership requests",
    adminOnly: true,
  },
  {
    href: "/admin/alerts",
    label: "Urgent",
    description: "Alert broadcasts",
    adminOnly: true,
  },
  {
    href: "/admin/guests",
    label: "Guests",
    description: "Visitor follow-up",
    adminOnly: true,
  },
  {
    href: "/admin/website-inquiries",
    label: "Website inquiries",
    description: "Contact form messages from shanahcity.org",
    adminOnly: true,
  },
  {
    href: "/admin/form-notifications",
    label: "Form notifications",
    description: "Email, push, and inbox routing for public forms",
    adminOnly: true,
  },
  {
    href: "/admin/people",
    label: "People",
    description: "Member directory",
    adminOnly: true,
  },
  {
    href: "/admin/birthdays",
    label: "Birthday Celebration Center",
    description: "Local parish birthdays, office entry, profile reminders, and held publishing",
    birthdaysAllowed: true,
  },
  {
    href: "/admin/certificates",
    label: "Certificates",
    description: "Baby dedication certificates, private history, and print settings",
    certificatesAllowed: true,
  },
  {
    href: "/finance",
    label: "Finance Workspace",
    description: "Offerings, gifts, reports, Covenant Partners, and finance team access",
    financeWorkspace: true,
  },
  {
    href: "/admin/upper-room",
    label: "Upper Room prayer chain",
    description: "Tonight’s seven-hour guide, leaders, and live schedule",
    adminOnly: true,
  },
  {
    href: "/admin/prayer-schedule",
    label: "Schedule rotations",
    description: "Prayer, preaching, and opening prayer leader schedules",
    adminOnly: true,
  },
  {
    href: "/admin/miracle-wall",
    label: "Prayer Warriors",
    description: "Miracle Wall moderation — approve, hide, and mark answered prayers",
    adminOnly: true,
  },
  {
    href: "/admin/attendance",
    label: "Attendance",
    description: "Service check-in, manual entries, and attendance reports",
    attendanceAllowed: true,
  },
  {
    href: "/admin/reports",
    label: "Reports",
    description: "Morning & evening clicks and leader reports",
    ministryManagementAllowed: true,
  },
  {
    href: "/marriage/admin/counselor-assignments",
    label: "Counselor assignments",
    description:
      "Premarital counselor requests, default counselor configuration, and Senior Pastor approval",
    marriageCounselorAssignmentsAllowed: true,
  },
] as const;

export function canAccessAdminPortal(permissions: AdminPortalPermissions) {
  return (
    permissions.canManageAdmin ||
    permissions.canReviewMinistryReports ||
    permissions.canAccessFinance ||
    Boolean(permissions.canManageAttendance) ||
    Boolean(permissions.canManageCertificates) ||
    Boolean(permissions.canManageBirthdays)
  );
}

export function filterAdminPortalLinks(permissions: AdminPortalPermissions) {
  return ADMIN_PORTAL_LINKS.filter((link) => {
    if ("attendanceAllowed" in link && link.attendanceAllowed) {
      return Boolean(permissions.canManageAttendance);
    }
    if ("certificatesAllowed" in link && link.certificatesAllowed) {
      return Boolean(permissions.canManageCertificates);
    }
    if ("birthdaysAllowed" in link && link.birthdaysAllowed) {
      return Boolean(permissions.canManageBirthdays);
    }
    if ("marriageCounselorAssignmentsAllowed" in link && link.marriageCounselorAssignmentsAllowed) {
      return Boolean(permissions.canAccessMarriageCounselorAssignments);
    }
    if ("financeWorkspace" in link && link.financeWorkspace) {
      return Boolean(permissions.canAccessFinanceTeam);
    }
    if ("pastoralAllowed" in link && link.pastoralAllowed) {
      return permissions.canReviewMinistryReports;
    }
    if ("ministryManagementAllowed" in link && link.ministryManagementAllowed) {
      return permissions.canManageAdmin || permissions.canReviewMinistryReports;
    }
    if ("financeAllowed" in link && link.financeAllowed) {
      return permissions.canManageAdmin || permissions.canAccessFinance;
    }
    if ("adminOnly" in link && link.adminOnly) {
      return permissions.canManageAdmin;
    }
    return permissions.canManageAdmin;
  });
}
