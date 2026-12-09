export type AudienceDefinition = {
  key: string;
  label: string;
  groupId?: string;
  kind: "members" | "group" | "visitors" | "parents" | "individual";
};

export const COMMUNICATION_AUDIENCES: AudienceDefinition[] = [
  { key: "individual", label: "Individual church member", kind: "individual" },
  { key: "members", label: "All eligible church members", kind: "members" },
  { key: "frontliners", label: "FrontLiners", groupId: "group-frontliners", kind: "group" },
  { key: "pastors", label: "Pastors and leadership", groupId: "group-pastors", kind: "group" },
  { key: "leaders", label: "Leaders", groupId: "group-leaders", kind: "group" },
  { key: "men", label: "Men of Legacy", groupId: "group-men-legacy", kind: "group" },
  { key: "women", label: "Transformed Women", groupId: "group-shanah-ladies", kind: "group" },
  { key: "young-adults", label: "Young Adults", groupId: "group-young-adults", kind: "group" },
  { key: "worship", label: "Shanah Worship", groupId: "group-choir", kind: "group" },
  { key: "visitors", label: "First-time visitors", kind: "visitors" },
  { key: "parents", label: "Parents and guardians", kind: "parents" },
];

export function audienceByKey(key: string) {
  return COMMUNICATION_AUDIENCES.find((item) => item.key === key) ?? null;
}

export function idsFromJson(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.length > 0);
}

export function dedupeIds(ids: string[]) {
  return Array.from(new Set(ids));
}
