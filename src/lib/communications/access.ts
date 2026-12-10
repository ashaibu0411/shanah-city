export type CommunicationsRole = "senior_pastor" | "administrator" | "ministry_leader" | "member" | "none";

export type CommunicationsAccess = {
  role: CommunicationsRole;
  allowed: boolean;
  canCompose: boolean;
  canManageTemplates: boolean;
  canViewAllAudiences: boolean;
  canViewPhones: boolean;
  canApprove: boolean;
  canEditSettings: boolean;
  canSend: boolean;
  audienceGroupIds: string[];
};

export function resolveCommunicationsAccess(input: {
  signedIn: boolean;
  seniorPastor: boolean;
  administrator: boolean;
  ledGroupIds: string[];
}): CommunicationsAccess {
  const led = input.ledGroupIds.filter(Boolean);
  const role: CommunicationsRole = !input.signedIn
    ? "none"
    : input.seniorPastor
      ? "senior_pastor"
      : input.administrator
        ? "administrator"
        : led.length
          ? "ministry_leader"
          : "member";
  const pastor = role === "senior_pastor";
  const admin = role === "administrator";
  const leader = role === "ministry_leader";
  return {
    role,
    allowed: pastor || admin || leader,
    canCompose: pastor || admin || leader,
    canManageTemplates: pastor || admin,
    canViewAllAudiences: pastor || admin,
    canViewPhones: pastor || admin,
    canApprove: pastor,
    canEditSettings: pastor,
    canSend: false,
    audienceGroupIds: pastor || admin ? [] : led,
  };
}

const OPEN = new Set(["draft", "scheduled", "pending_approval", "paused"]);

export function canCancelCampaign(status: string) {
  return OPEN.has(status);
}

export function campaignSaveStatus(requested: string, role: CommunicationsRole) {
  if (requested === "scheduled" && role === "senior_pastor") return "scheduled";
  if (requested === "scheduled" || requested === "pending_approval" || role === "ministry_leader") return "pending_approval";
  return "draft";
}

export type SendScope = "individual" | "group" | "bulk" | "scheduled";

/** Eligible recipients allowed in one small-group send. A larger ministry group stays on the bulk gate. */
export const SMALL_GROUP_MAX = 10;

export function sendScopeForAudience(kind: string, eligibleCount: number): Exclude<SendScope, "scheduled"> {
  if (kind === "individual") return "individual";
  if (kind === "group" && eligibleCount <= SMALL_GROUP_MAX) return "group";
  return "bulk";
}

/** Ministry groups stay on the group gate so a list over the cap is refused directly. */
export function dispatchKindForAudience(kind: string | null | undefined, eligibleCount: number): Exclude<SendScope, "scheduled"> {
  if (kind === "group") return "group";
  return sendScopeForAudience(kind ?? "members", eligibleCount);
}

export type TransmissionEnv = {
  individualEnabled: boolean;
  groupEnabled: boolean;
  bulkEnabled: boolean;
  schedulerEnabled: boolean;
  paused: boolean;
  limitApproved: boolean;
  individualDisabled: boolean;
  groupDisabled: boolean;
  bulkDisabled: boolean;
  scheduleDisabled: boolean;
};

export type TransmissionPermissions = {
  canPrepare: boolean;
  canSubmitForApproval: boolean;
  canApprove: boolean;
  canSendIndividual: boolean;
  canSendGroup: boolean;
  canSendBulk: boolean;
  canScheduleSend: boolean;
  canManageSpend: boolean;
  approvalTransmits: false;
};

/** Each scope stays off until its own flag is on. Approval never transmits. */
export function transmissionPermissions(role: CommunicationsRole, env: TransmissionEnv): TransmissionPermissions {
  const pastor = role === "senior_pastor";
  const staff = pastor || role === "administrator" || role === "ministry_leader";
  const open = pastor && !env.paused && env.limitApproved;
  return {
    canPrepare: staff,
    canSubmitForApproval: role === "administrator" || role === "ministry_leader",
    canApprove: pastor,
    canSendIndividual: open && env.individualEnabled && !env.individualDisabled,
    canSendGroup: open && env.groupEnabled && !env.groupDisabled,
    canSendBulk: open && env.bulkEnabled && !env.bulkDisabled,
    canScheduleSend: open && env.schedulerEnabled && !env.scheduleDisabled,
    canManageSpend: pastor,
    approvalTransmits: false,
  };
}

export function liveSendAllowed(input: {
  role: CommunicationsRole;
  scope: SendScope;
  audienceScope: Exclude<SendScope, "scheduled">;
  confirmed: boolean;
  confirmBulk?: boolean;
  transportConfigured: boolean;
  permissions: TransmissionPermissions;
}) {
  if (input.role !== "senior_pastor") return { ok: false, reason: "Only the Senior Pastor can send." };
  if (!input.confirmed) return { ok: false, reason: "Confirm the exact message before sending." };
  if (input.audienceScope === "bulk" && input.confirmBulk !== true) return { ok: false, reason: "Confirm the recipient count, exclusions, cost, and remaining budget before a large send." };
  if (!input.transportConfigured) return { ok: false, reason: "Twilio is not configured." };
  if (!input.permissions.canManageSpend) return { ok: false, reason: "Sending is disabled." };
  const audienceOk = input.audienceScope === "individual"
    ? input.permissions.canSendIndividual
    : input.audienceScope === "group"
      ? input.permissions.canSendGroup
      : input.permissions.canSendBulk;
  if (!audienceOk) return { ok: false, reason: "Sending is disabled." };
  if (input.scope === "scheduled" && !input.permissions.canScheduleSend) return { ok: false, reason: "Scheduled sending is disabled." };
  return { ok: true, reason: null };
}
