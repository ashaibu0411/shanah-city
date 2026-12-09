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

const OPEN = new Set(["draft", "scheduled", "pending_approval"]);

export function canCancelCampaign(status: string) {
  return OPEN.has(status);
}

export function campaignSaveStatus(requested: string, role: CommunicationsRole) {
  if (requested === "scheduled" && (role === "senior_pastor" || role === "administrator")) return "scheduled";
  if (requested === "pending_approval" || role === "ministry_leader") return "pending_approval";
  return "draft";
}
