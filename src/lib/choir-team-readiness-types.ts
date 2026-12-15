import type { ChoirPreparationReadinessStatus } from "@/lib/choir-preparation-status";

export type ChoirTeamReadinessMemberRow = {
  userId: string;
  name: string;
  role: string;
  partRole: string | null;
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
  lastUpdatedAt: string | null;
  reminderSettings: {
    enabled: boolean;
    onPublish: boolean;
    hoursBeforeRehearsal: number[];
    leadershipSummaryHoursBefore: number;
  };
  history: Array<{
    planKey: string;
    serviceDate: string;
    serviceTime: string;
    title: string;
    overallReadinessPct: number;
    href: string;
  }>;
};
