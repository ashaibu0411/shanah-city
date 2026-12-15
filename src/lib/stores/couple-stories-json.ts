import { promises as fs } from "fs";
import path from "path";

export type StoryProfileRow = {
  id: string;
  coupleLinkId: string;
  status: string;
  version: number;
  draftJson: string;
  liveJson: string;
  updatedAt: string;
  publishedAt: string | null;
};

export type StoryApprovalRow = { id: string; profileId: string; version: number; userId: string; approvedAt: string };
export type StoryMediaRow = {
  id: string;
  profileId: string;
  ownerUserId: string;
  album: string;
  caption: string;
  alt: string;
  takenOn: string | null;
  sortOrder: number;
  contentType: string;
  dataBase64: string;
  byteSize: number;
  peopleConsent: boolean;
  removed: boolean;
  createdAt: string;
};
export type StoryCommentRow = { id: string; profileId: string; userId: string; body: string; status: string; createdAt: string };
export type StoryReactionRow = { id: string; profileId: string; userId: string; kind: string; createdAt: string };
export type StoryReportRow = { id: string; targetType: string; targetId: string; userId: string; reason: string; status: string; createdAt: string };
export type StorySpotlightRow = {
  id: string;
  profileId: string;
  status: string;
  intro: string;
  testimony: string;
  wisdom: string;
  publishAt: string | null;
  acceptedJson: string;
  createdAt: string;
};
export type StoryOptInRow = {
  id: string;
  coupleLinkId: string;
  userId: string;
  shareMonthDay: boolean;
  shareYear: boolean;
  shareDuration: boolean;
  updatedAt: string;
};

type Shape = {
  profiles: StoryProfileRow[];
  approvals: StoryApprovalRow[];
  media: StoryMediaRow[];
  comments: StoryCommentRow[];
  reactions: StoryReactionRow[];
  reports: StoryReportRow[];
  spotlights: StorySpotlightRow[];
  optIns: StoryOptInRow[];
};

const EMPTY: Shape = { profiles: [], approvals: [], media: [], comments: [], reactions: [], reports: [], spotlights: [], optIns: [] };
const FILE = path.join(process.cwd(), "data", "couple-stories.json");

async function readShape(): Promise<Shape> {
  try {
    return { ...EMPTY, ...(JSON.parse(await fs.readFile(FILE, "utf8")) as Shape) };
  } catch {
    return { ...EMPTY, profiles: [], approvals: [], media: [], comments: [], reactions: [], reports: [], spotlights: [], optIns: [] };
  }
}

async function writeShape(data: Shape) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data));
}

export async function listStoryProfiles() {
  return (await readShape()).profiles;
}

export async function getStoryProfileByLink(coupleLinkId: string) {
  return (await readShape()).profiles.find((row) => row.coupleLinkId === coupleLinkId) ?? null;
}

export async function getStoryProfile(id: string) {
  return (await readShape()).profiles.find((row) => row.id === id) ?? null;
}

export async function saveStoryProfile(row: StoryProfileRow) {
  const data = await readShape();
  const index = data.profiles.findIndex((item) => item.id === row.id);
  if (index >= 0) data.profiles[index] = row;
  else data.profiles.push(row);
  await writeShape(data);
  return row;
}

export async function listStoryApprovals(profileId: string, version: number) {
  return (await readShape()).approvals.filter((row) => row.profileId === profileId && row.version === version);
}

export async function saveStoryApproval(row: StoryApprovalRow) {
  const data = await readShape();
  const index = data.approvals.findIndex((item) => item.profileId === row.profileId && item.version === row.version && item.userId === row.userId);
  if (index >= 0) data.approvals[index] = row;
  else data.approvals.push(row);
  await writeShape(data);
  return row;
}

export async function listStoryMedia(profileId: string) {
  return (await readShape()).media.filter((row) => row.profileId === profileId && !row.removed).sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function getStoryMedia(id: string) {
  return (await readShape()).media.find((row) => row.id === id && !row.removed) ?? null;
}

export async function saveStoryMedia(row: StoryMediaRow) {
  const data = await readShape();
  data.media.push(row);
  await writeShape(data);
  return row;
}

export async function updateStoryMedia(id: string, patch: Partial<StoryMediaRow>) {
  const data = await readShape();
  const index = data.media.findIndex((row) => row.id === id);
  if (index < 0) return null;
  data.media[index] = { ...data.media[index], ...patch, id };
  await writeShape(data);
  return data.media[index];
}

export async function listStoryComments(profileId: string) {
  return (await readShape()).comments.filter((row) => row.profileId === profileId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function saveStoryComment(row: StoryCommentRow) {
  const data = await readShape();
  data.comments.push(row);
  await writeShape(data);
  return row;
}

export async function updateStoryComment(id: string, status: string) {
  const data = await readShape();
  const index = data.comments.findIndex((row) => row.id === id);
  if (index < 0) return null;
  data.comments[index] = { ...data.comments[index], status };
  await writeShape(data);
  return data.comments[index];
}

export async function listStoryReactions(profileId: string) {
  return (await readShape()).reactions.filter((row) => row.profileId === profileId);
}

export async function toggleStoryReaction(row: StoryReactionRow) {
  const data = await readShape();
  const index = data.reactions.findIndex((item) => item.profileId === row.profileId && item.userId === row.userId && item.kind === row.kind);
  if (index >= 0) {
    data.reactions.splice(index, 1);
    await writeShape(data);
    return false;
  }
  data.reactions.push(row);
  await writeShape(data);
  return true;
}

export async function listStoryReports() {
  return (await readShape()).reports.filter((row) => row.status === "open");
}

export async function saveStoryReport(row: StoryReportRow) {
  const data = await readShape();
  data.reports.push(row);
  await writeShape(data);
  return row;
}

export async function updateStoryReport(id: string, status: string) {
  const data = await readShape();
  const index = data.reports.findIndex((row) => row.id === id);
  if (index < 0) return null;
  data.reports[index] = { ...data.reports[index], status };
  await writeShape(data);
  return data.reports[index];
}

export async function listStorySpotlights() {
  return (await readShape()).spotlights;
}

export async function saveStorySpotlight(row: StorySpotlightRow) {
  const data = await readShape();
  const index = data.spotlights.findIndex((item) => item.id === row.id);
  if (index >= 0) data.spotlights[index] = row;
  else data.spotlights.push(row);
  await writeShape(data);
  return row;
}

export async function listStoryOptIns(coupleLinkId: string) {
  return (await readShape()).optIns.filter((row) => row.coupleLinkId === coupleLinkId);
}

export async function saveStoryOptIn(row: StoryOptInRow) {
  const data = await readShape();
  const index = data.optIns.findIndex((item) => item.coupleLinkId === row.coupleLinkId && item.userId === row.userId);
  if (index >= 0) data.optIns[index] = row;
  else data.optIns.push(row);
  await writeShape(data);
  return row;
}
