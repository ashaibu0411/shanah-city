export const MIRACLE_WALL_VISIBILITIES = ["public", "anonymous", "confidential"] as const;
export type MiracleWallVisibility = (typeof MIRACLE_WALL_VISIBILITIES)[number];

export const MIRACLE_WALL_MODERATION_STATUSES = ["pending", "approved", "hidden"] as const;
export type MiracleWallModerationStatus = (typeof MIRACLE_WALL_MODERATION_STATUSES)[number];

export type MiracleWallPublicRecord = {
  id: string;
  body: string;
  visibility: MiracleWallVisibility;
  displayName: string;
  prayingCount: number;
  isAnswered: boolean;
  answeredAt: string | null;
  testimony: string | null;
  createdAt: string;
  viewerIsPraying: boolean;
};

export type MiracleWallMineRecord = {
  id: string;
  body: string;
  visibility: MiracleWallVisibility;
  moderationStatus: MiracleWallModerationStatus;
  prayingCount: number;
  isAnswered: boolean;
  answeredAt: string | null;
  answeredNote: string | null;
  testimony: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MiracleWallAdminRecord = MiracleWallMineRecord & {
  submitterUserId: string | null;
  submitterName: string | null;
  submitterEmail: string | null;
  moderatedAt: string | null;
  moderatedByName: string | null;
};

export const MIRACLE_WALL_VISIBILITY_LABELS: Record<MiracleWallVisibility, string> = {
  confidential: "Pastoral team only (default — not on public wall)",
  anonymous: "Publish on the wall without my name (reviewed first)",
  public: "Publish on the wall with my name (I consent to public sharing)",
};

export const MIRACLE_WALL_MODERATION_LABELS: Record<MiracleWallModerationStatus, string> = {
  pending: "Awaiting review",
  approved: "Approved",
  hidden: "Hidden",
};

export function parseMiracleWallVisibility(value: unknown): MiracleWallVisibility | null {
  const v = String(value ?? "").trim();
  return (MIRACLE_WALL_VISIBILITIES as readonly string[]).includes(v)
    ? (v as MiracleWallVisibility)
    : null;
}

export function parseMiracleWallModerationStatus(
  value: unknown,
): MiracleWallModerationStatus | null {
  const v = String(value ?? "").trim();
  return (MIRACLE_WALL_MODERATION_STATUSES as readonly string[]).includes(v)
    ? (v as MiracleWallModerationStatus)
    : null;
}

export function miracleWallDisplayName(input: {
  visibility: MiracleWallVisibility;
  submitterName: string | null;
}): string {
  if (input.visibility === "anonymous") return "Anonymous";
  if (input.visibility === "confidential") return "Confidential request";
  const name = input.submitterName?.trim();
  return name || "A church friend";
}