export type KidsTeacherRole = "teacher" | "assistant" | "substitute";
export type KidsAssignmentStatus = "pending" | "confirmed" | "needs_replacement" | "declined";

export type KidsLessonCurriculum = {
  bibleStory?: string;
  teachingObjectives?: string;
  discussionQuestions?: string[];
  games?: string;
  crafts?: string;
  activities?: string;
  preparationChecklist?: string[];
  downloadableMaterials?: string;
};

export type KidsTeacherAssignment = {
  id: string;
  userId: string;
  userName: string;
  role: KidsTeacherRole;
  ageGroup: string;
  service: string;
  serviceDate: string;
  status: KidsAssignmentStatus;
  notes?: string;
  assignedBy: string;
  createdAt: string;
  updatedAt: string;
};

export type KidsVolunteerProfile = {
  userId: string;
  userName: string;
  roles: string[];
  onboardingComplete: boolean;
  /** @deprecated use safeguardingLeaderVerifiedAt */
  safeguardingCompletedAt?: string;
  safeguardingSelfAttestedAt?: string;
  safeguardingLeaderVerifiedAt?: string;
  availabilityNotes?: string;
  /** Ministry access role. Classroom assignments stay on KidsTeacherAssignment. */
  ministryRole?: string | null;
  /** pending until safeguarding is verified. null means a legacy profile. */
  accessStatus?: "pending" | "active" | "suspended" | "revoked" | null;
  updatedAt: string;
};

export type KidsLessonCompletion = {
  id: string;
  lessonId: string;
  weekStarting: string;
  ageGroup: string;
  service: string;
  serviceDate: string;
  completedBy: string;
  completedByName: string;
  notes?: string;
  completedAt: string;
};

export type KidsAnnouncement = {
  id: string;
  title: string;
  body: string;
  audience: "all_teachers" | "leaders_only";
  createdBy: string;
  createdByName: string;
  publishedAt?: string;
  createdAt: string;
};

/** Child search hit for teacher check-in (no public exposure). */
export type KidsChildSearchResult = {
  familyMemberId: string;
  childName: string;
  parentUserId: string;
  parentName: string;
  suggestedAgeGroup?: string;
};

export type KidsLeaderSnapshot = {
  totalChildrenCheckedIn: number;
  headcount: { ageGroup: string; count: number }[];
  assignmentsToday: number;
  unconfirmedAssignments: number;
  uncoveredRooms: string[];
  publishedLessonsThisWeek: number;
  openIncidents: number;
  volunteersOnboarded: number;
  volunteersNeedingSafeguarding: number;
  upcomingAssignments: KidsTeacherAssignment[];
  attentionItems: string[];
};

export type KidsCurriculumReviewState = {
  weekIndex: number;
  roomIndex: number;
  status: "draft" | "in_review" | "approved" | "published";
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
  publishedBy?: string;
  publishedByName?: string;
  publishedAt?: string;
  updatedAt: string;
};

export type KidsCurriculumFeedback = {
  id: string;
  weekIndex: number;
  roomIndex: number;
  message: string;
  category: "script" | "media" | "activity" | "printable" | "theology" | "general";
  createdBy: string;
  createdByName: string;
  createdAt: string;
};

export function getServiceDateLabel(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function suggestAgeGroupFromBirthYear(birthYear?: string) {
  if (!birthYear) return undefined;
  const year = Number.parseInt(birthYear, 10);
  if (!Number.isFinite(year)) return undefined;
  const age = new Date().getFullYear() - year;
  if (age <= 2) return "Nursery (0-2)";
  if (age <= 5) return "Preschool (3-5)";
  if (age <= 11) return "Elementary (6-11)";
  return "Youth (12+)";
}