import type { ChoirPreparationReadinessStatus } from "@/lib/choir-preparation-status";

export type ChoirTeamReadinessMemberRow = {
  userId: string;
  name: string;
  role: string;
  partRole: string | null;
  photoUrl: string | null;
  vocalSection: string | null;
  instrument: string | null;
  status: ChoirPreparationReadinessStatus;
  statusLabel: string;
  taskDoneCount: number;
  taskTotalCount: number;
  availabilityConfirmed: boolean;
  availabilityStatus: "available" | "unavailable" | "maybe" | "not_responded" | "unknown";
  needsAssistance: boolean;
  assistanceNote: string | null;
  assistanceFocus: string | null;
  updatedAt: string | null;
  eligibleForReadinessPct: boolean;
};

export type ChoirPreparationDeliveryRow = {
  id: string;
  planKey: string;
  userId: string;
  kind: string;
  sentAt: string;
};

export type ChoirTeamReadinessOverview = {
  groupId: string;
  planKey: string;
  serviceDate: string;
  serviceTime: string;
  serviceTitle: string;
  rehearsalDate: string | null;
  rehearsalTime: string | null;
  checklistHref: string;
  totalAssigned: number;
  fullyPrepared: number;
  stillPreparing: number;
  notResponded: number;
  needsAssistance: number;
  unavailableSeparated: number;
  overallReadinessPct: number;
  taskBreakdown: Array<{ id: string; label: string; completedCount: number }>;
  members: ChoirTeamReadinessMemberRow[];
  filterOptions: {
    vocalSections: string[];
    instruments: string[];
    roles: string[];
  };
  lastUpdatedAt: string | null;
  reminderSettings: {
    enabled: boolean;
    onPublish: boolean;
    remindAt48h: boolean;
    remindAt24h: boolean;
    remindAt3h: boolean;
    leadershipSummaryEnabled: boolean;
    hoursBeforeRehearsal: number[];
    leadershipSummaryHoursBefore: number;
    lastSchedulerAt: string | null;
    lastSchedulerResult: Record<string, unknown> | null;
  };
  recipientPreview: {
    assignedCount: number;
    eligibleOutstandingCount: number;
    unavailableCount: number;
    fullyPreparedCount: number;
  };
  deliveryHistory: ChoirPreparationDeliveryRow[];
  history: Array<{
    planKey: string;
    serviceDate: string;
    serviceTime: string;
    title: string;
    overallReadinessPct: number;
    href: string;
  }>;
  automationApproved: boolean;
};
