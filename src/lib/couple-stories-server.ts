import { randomUUID } from "crypto";
import type { PublicMember } from "@/lib/auth-types";
import { getUserById } from "@/lib/auth-server";
import { daysUntilAnniversary, marriageDuration } from "@/lib/couple-anniversary-utils";
import { getCoupleLinkById } from "@/lib/couple-link-server";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import { canViewCouplePrayerAsLeader, isPowerCouplesMember } from "@/lib/couple-prayer-access-server";
import { stripJpegMetadata } from "@/lib/couple-love-studio-server";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { getPublicDisplayName } from "@/lib/member-display-name";
import { useDatabase } from "@/lib/use-database";
import * as storyDb from "@/lib/stores/couple-stories-db";
import * as storyJson from "@/lib/stores/couple-stories-json";
import type { StoryProfileRow } from "@/lib/stores/couple-stories-json";

const store = () => (useDatabase() ? storyDb : storyJson);

export const STORY_SECTION_TITLES = [
  "Meet the Couple",
  "How We Met",
  "Our First Date",
  "The Proposal",
  "Our Wedding",
  "Our Marriage Journey",
  "God in Our Marriage",
  "Challenges We Have Overcome",
  "Our Favorite Memories",
  "Things We Love Doing Together",
  "Marriage Wisdom",
  "Our Favorite Scripture",
  "Our Vision for the Future",
] as const;

export const STORY_ALBUMS = [
  "Our Wedding",
  "Our Engagement",
  "Our Adventures",
  "Anniversary Celebrations",
  "Then and Now",
  "Favorite Moments",
] as const;

export type StorySection = { id: string; title: string; body: string };
export type StoryMilestone = { id: string; kind: string; title: string; occurredOn: string; body: string; visible: boolean };
export type StoryDraft = {
  tagline: string;
  introduction: string;
  weddingDate: string;
  shareDuration: boolean;
  shareMonthDay: boolean;
  sections: StorySection[];
  scriptureRef: string;
  scriptureText: string;
  wisdom: string;
  coverMediaId: string | null;
  milestones: StoryMilestone[];
  mediaIds: string[];
};

const MILESTONE_KINDS = new Set(["meeting", "date", "engagement", "wedding", "anniversary", "achievement", "testimony", "custom"]);

function emptyDraft(): StoryDraft {
  return {
    tagline: "",
    introduction: "",
    weddingDate: "",
    shareDuration: false,
    shareMonthDay: false,
    sections: [],
    scriptureRef: "",
    scriptureText: "",
    wisdom: "",
    coverMediaId: null,
    milestones: [],
    mediaIds: [],
  };
}

function clip(value: unknown, max: number) {
  return String(value ?? "").trim().slice(0, max);
}

function parseDraft(raw: string): StoryDraft {
  try {
    const value = JSON.parse(raw) as Partial<StoryDraft>;
    const base = emptyDraft();
    return {
      ...base,
      tagline: clip(value.tagline, 120),
      introduction: clip(value.introduction, 600),
      weddingDate: /^\d{4}-\d{2}-\d{2}$/.test(String(value.weddingDate ?? "")) ? String(value.weddingDate) : "",
      shareDuration: value.shareDuration === true,
      shareMonthDay: value.shareMonthDay === true,
      sections: Array.isArray(value.sections)
        ? value.sections.slice(0, 24).map((section) => ({
            id: clip(section.id, 40) || randomUUID(),
            title: clip(section.title, 80),
            body: clip(section.body, 4000),
          })).filter((section) => section.title)
        : [],
      scriptureRef: clip(value.scriptureRef, 80),
      scriptureText: clip(value.scriptureText, 400),
      wisdom: clip(value.wisdom, 800),
      coverMediaId: value.coverMediaId ? clip(value.coverMediaId, 80) : null,
      milestones: Array.isArray(value.milestones)
        ? value.milestones.slice(0, 40).map((item) => ({
            id: clip(item.id, 40) || randomUUID(),
            kind: MILESTONE_KINDS.has(String(item.kind)) ? String(item.kind) : "custom",
            title: clip(item.title, 80),
            occurredOn: /^\d{4}-\d{2}-\d{2}$/.test(String(item.occurredOn ?? "")) ? String(item.occurredOn) : "",
            body: clip(item.body, 600),
            visible: item.visible !== false,
          })).filter((item) => item.title)
        : [],
      mediaIds: Array.isArray(value.mediaIds) ? value.mediaIds.map((id) => clip(id, 80)).filter(Boolean).slice(0, 40) : [],
    };
  } catch {
    return emptyDraft();
  }
}

async function requireMember(user: PublicMember) {
  if (!(await isPowerCouplesMember(user.id))) throw new Error("Our Love Stories is for Power Couples members.");
}

async function requireLeader(user: PublicMember) {
  if (!(await canViewCouplePrayerAsLeader(user))) throw new Error("Only Power Couples leaders can moderate community stories.");
}

function liveVisible(row: StoryProfileRow) {
  return Boolean(row.liveJson) && (row.status === "published" || row.status === "awaiting");
}

async function namesFor(coupleLinkId: string) {
  const link = await getCoupleLinkById(coupleLinkId);
  if (!link || link.status !== "active") return null;
  const [a, b] = await Promise.all([getUserById(link.userAId), getUserById(link.userBId)]);
  if (!a || !b) return null;
  return { link, names: [getPublicDisplayName(a), getPublicDisplayName(b)] as [string, string] };
}

async function notifySpouse(partnerId: string, coupleLinkId: string, kind: string, dedupeKey: string, title: string, body: string, url: string) {
  await notifyLinkedPartner({
    partnerId,
    coupleLinkId,
    kind,
    dedupeKey,
    payload: { title, body, url },
  });
}

export async function withdrawStoriesForLink(coupleLinkId: string) {
  const row = await store().getStoryProfileByLink(coupleLinkId);
  if (!row || row.status === "withdrawn") return;
  await store().saveStoryProfile({ ...row, status: "withdrawn", updatedAt: new Date().toISOString() });
}

export async function listLoveStories(user: PublicMember, query = "") {
  await requireMember(user);
  const profiles = await store().listStoryProfiles();
  const cards: {
    id: string;
    names: [string, string];
    tagline: string;
    introduction: string;
    years: number | null;
    coverMediaId: string | null;
    publishedAt: string | null;
  }[] = [];
  for (const row of profiles) {
    if (!liveVisible(row)) continue;
    const people = await namesFor(row.coupleLinkId);
    if (!people) continue;
    const live = parseDraft(row.liveJson);
    const haystack = `${people.names.join(" ")} ${live.introduction} ${live.tagline}`.toLowerCase();
    if (query && !haystack.includes(query.trim().toLowerCase())) continue;
    const duration = live.shareDuration && live.weddingDate ? marriageDuration(live.weddingDate) : null;
    cards.push({
      id: row.id,
      names: people.names,
      tagline: live.tagline,
      introduction: live.introduction,
      years: duration?.years ?? null,
      coverMediaId: live.coverMediaId,
      publishedAt: row.publishedAt,
    });
  }
  cards.sort((a, b) => String(b.publishedAt ?? "").localeCompare(String(a.publishedAt ?? "")));
  const spotlights = (await store().listStorySpotlights())
    .filter((item) => item.status === "scheduled" && item.publishAt && new Date(item.publishAt).getTime() <= Date.now())
    .filter((item) => cards.some((card) => card.id === item.profileId));
  const featured = spotlights[0]
    ? { ...spotlights[0], card: cards.find((card) => card.id === spotlights[0].profileId) ?? null }
    : null;
  const anniversaries: {
    id: string;
    names: [string, string];
    days: number;
    monthDay: string;
    year: string;
    duration: ReturnType<typeof marriageDuration>;
  }[] = [];
  for (const card of cards) {
    const profile = profiles.find((row) => row.id === card.id);
    if (!profile) continue;
    const people = await namesFor(profile.coupleLinkId);
    if (!people?.link.anniversaryDate) continue;
    const optIns = await store().listStoryOptIns(profile.coupleLinkId);
    const both = [people.link.userAId, people.link.userBId].every((id) => optIns.some((row) => row.userId === id && row.shareMonthDay));
    if (!both) continue;
    const days = daysUntilAnniversary(people.link.anniversaryDate);
    if (days == null || days > 45) continue;
    const shareYear = [people.link.userAId, people.link.userBId].every((id) => optIns.some((row) => row.userId === id && row.shareYear));
    const shareDuration = [people.link.userAId, people.link.userBId].every((id) => optIns.some((row) => row.userId === id && row.shareDuration));
    anniversaries.push({
      id: card.id,
      names: card.names,
      days,
      monthDay: people.link.anniversaryDate.slice(5),
      year: shareYear ? people.link.anniversaryDate.slice(0, 4) : "",
      duration: shareDuration ? marriageDuration(people.link.anniversaryDate) : null,
    });
  }
  return { stories: cards, featured, anniversaries };
}

export async function openLoveStory(user: PublicMember, profileId: string) {
  await requireMember(user);
  const row = await store().getStoryProfile(profileId);
  if (!row || !liveVisible(row)) throw new Error("This story is not published.");
  const people = await namesFor(row.coupleLinkId);
  if (!people) throw new Error("This story is not published.");
  const live = parseDraft(row.liveJson);
  const media = (await store().listStoryMedia(row.id)).filter((item) => live.mediaIds.includes(item.id));
  const comments = (await store().listStoryComments(row.id)).filter((item) => item.status === "visible");
  const reactions = await store().listStoryReactions(row.id);
  const namedComments: { id: string; body: string; author: string; mine: boolean }[] = [];
  for (const comment of comments) {
    const author = await getUserById(comment.userId);
    namedComments.push({ id: comment.id, body: comment.body, author: author ? getPublicDisplayName(author) : "Member", mine: comment.userId === user.id });
  }
  const duration = live.shareDuration && live.weddingDate ? marriageDuration(live.weddingDate) : null;
  return {
    id: row.id,
    names: people.names,
    tagline: live.tagline,
    introduction: live.introduction,
    weddingDate: live.shareMonthDay ? live.weddingDate : "",
    duration,
    sections: live.sections,
    scriptureRef: live.scriptureRef,
    scriptureText: live.scriptureText,
    wisdom: live.wisdom,
    coverMediaId: live.coverMediaId,
    milestones: live.milestones.filter((item) => item.visible && item.occurredOn),
    media: media.map((item) => ({ id: item.id, album: item.album, caption: item.caption, alt: item.alt, takenOn: item.takenOn, sortOrder: item.sortOrder })),
    comments: namedComments,
    mineCelebrate: reactions.some((item) => item.userId === user.id && item.kind === "celebrate"),
    minePraying: reactions.some((item) => item.userId === user.id && item.kind === "pray"),
  };
}

async function ownProfile(user: PublicMember) {
  await requireMember(user);
  const link = await assertActiveCoupleWorkspace(user);
  let row = await store().getStoryProfileByLink(link.id);
  if (!row) {
    row = await store().saveStoryProfile({
      id: randomUUID(),
      coupleLinkId: link.id,
      status: "draft",
      version: 1,
      draftJson: JSON.stringify(emptyDraft()),
      liveJson: "",
      updatedAt: new Date().toISOString(),
      publishedAt: null,
    });
  }
  return { link, row };
}

export async function getLoveStoryEditor(user: PublicMember) {
  const { link, row } = await ownProfile(user);
  const approvals = await store().listStoryApprovals(row.id, row.version);
  const partnerId = partnerIdFromLink(link, user.id);
  return {
    id: row.id,
    status: row.status,
    version: row.version,
    draft: parseDraft(row.draftJson),
    live: row.liveJson ? parseDraft(row.liveJson) : null,
    mineApproved: approvals.some((item) => item.userId === user.id),
    partnerApproved: partnerId ? approvals.some((item) => item.userId === partnerId) : false,
    albums: STORY_ALBUMS,
    suggestedSections: STORY_SECTION_TITLES,
    media: (await store().listStoryMedia(row.id)).map((item) => ({
      id: item.id,
      album: item.album,
      caption: item.caption,
      alt: item.alt,
      takenOn: item.takenOn,
      sortOrder: item.sortOrder,
    })),
  };
}

export async function saveLoveStoryDraft(user: PublicMember, input: Record<string, unknown>) {
  const { row } = await ownProfile(user);
  if (row.status === "withdrawn") {
    // A withdrawn story stays hidden until both spouses approve a new version.
  }
  const draft = parseDraft(JSON.stringify(input.draft ?? input));
  await store().saveStoryProfile({
    ...row,
    draftJson: JSON.stringify(draft),
    status: row.status === "awaiting" ? "draft" : row.status,
    updatedAt: new Date().toISOString(),
  });
  return getLoveStoryEditor(user);
}

export async function submitLoveStory(user: PublicMember) {
  const { link, row } = await ownProfile(user);
  const version = row.version + 1;
  const saved = await store().saveStoryProfile({
    ...row,
    version,
    status: "awaiting",
    updatedAt: new Date().toISOString(),
  });
  const partnerId = partnerIdFromLink(link, user.id);
  if (partnerId) {
    await notifySpouse(partnerId, link.id, "stories-approval", `stories-approval:${link.id}:${partnerId}:${version}`, "A love story is ready for you", "Your spouse asked you to review your community profile.", "/couples/community/stories/edit");
  }
  void saved;
  return getLoveStoryEditor(user);
}

export async function approveLoveStory(user: PublicMember) {
  const { link, row } = await ownProfile(user);
  if (row.status !== "awaiting") throw new Error("Submit the profile before approving it.");
  await store().saveStoryApproval({
    id: randomUUID(),
    profileId: row.id,
    version: row.version,
    userId: user.id,
    approvedAt: new Date().toISOString(),
  });
  const approvals = await store().listStoryApprovals(row.id, row.version);
  const both = [link.userAId, link.userBId].every((id) => approvals.some((item) => item.userId === id));
  if (both) {
    await store().saveStoryProfile({
      ...row,
      status: "published",
      liveJson: row.draftJson,
      publishedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const partnerId = partnerIdFromLink(link, user.id);
    if (partnerId) {
      await notifySpouse(partnerId, link.id, "stories-published", `stories-published:${link.id}:${row.version}:${partnerId}`, "Your love story is published", "Both of you approved this version.", `/couples/community/stories/${row.id}`);
    }
  }
  return getLoveStoryEditor(user);
}

export async function unpublishLoveStory(user: PublicMember) {
  const { row } = await ownProfile(user);
  await store().saveStoryProfile({ ...row, status: "withdrawn", updatedAt: new Date().toISOString() });
  return getLoveStoryEditor(user);
}

export async function saveLoveStoryMedia(user: PublicMember, input: { album: string; caption: string; alt: string; takenOn: string; dataBase64: string; peopleConsent: boolean }) {
  const { row } = await ownProfile(user);
  if (!input.peopleConsent) throw new Error("Confirm you have permission to share the people in this photograph.");
  if (!STORY_ALBUMS.includes(input.album as (typeof STORY_ALBUMS)[number])) throw new Error("Choose an album.");
  const raw = input.dataBase64.replace(/^data:[^;]+;base64,/, "");
  const bytes = Buffer.from(stripJpegMetadata(Buffer.from(raw, "base64")));
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("Photographs must be JPEG images.");
  if (bytes.length > 900_000) throw new Error("Photograph must be under about 900 KB.");
  const existing = await store().listStoryMedia(row.id);
  const media = await store().saveStoryMedia({
    id: randomUUID(),
    profileId: row.id,
    ownerUserId: user.id,
    album: input.album,
    caption: clip(input.caption, 160),
    alt: clip(input.alt, 160) || "Photograph from our marriage",
    takenOn: /^\d{4}-\d{2}-\d{2}$/.test(input.takenOn) ? input.takenOn : null,
    sortOrder: existing.length,
    contentType: "image/jpeg",
    dataBase64: bytes.toString("base64"),
    byteSize: bytes.length,
    peopleConsent: true,
    removed: false,
    createdAt: new Date().toISOString(),
  });
  const draft = parseDraft(row.draftJson);
  draft.mediaIds = [...draft.mediaIds, media.id];
  if (!draft.coverMediaId) draft.coverMediaId = media.id;
  await store().saveStoryProfile({ ...row, draftJson: JSON.stringify(draft), updatedAt: new Date().toISOString() });
  return { id: media.id };
}

export async function updateLoveStoryMedia(user: PublicMember, input: { mediaId: string; remove?: boolean; caption?: string; alt?: string; sortOrder?: number; cover?: boolean }) {
  const { row } = await ownProfile(user);
  const media = await store().getStoryMedia(input.mediaId);
  if (!media || media.profileId !== row.id) throw new Error("Photograph not found.");
  if (input.remove) {
    await store().updateStoryMedia(media.id, { removed: true });
    const draft = parseDraft(row.draftJson);
    draft.mediaIds = draft.mediaIds.filter((id) => id !== media.id);
    if (draft.coverMediaId === media.id) draft.coverMediaId = draft.mediaIds[0] ?? null;
    const live = row.liveJson ? parseDraft(row.liveJson) : null;
    if (live) {
      live.mediaIds = live.mediaIds.filter((id) => id !== media.id);
      if (live.coverMediaId === media.id) live.coverMediaId = live.mediaIds[0] ?? null;
    }
    await store().saveStoryProfile({
      ...row,
      draftJson: JSON.stringify(draft),
      liveJson: live ? JSON.stringify(live) : row.liveJson,
      updatedAt: new Date().toISOString(),
    });
    return { removed: true };
  }
  await store().updateStoryMedia(media.id, {
    caption: input.caption != null ? clip(input.caption, 160) : media.caption,
    alt: input.alt != null ? clip(input.alt, 160) : media.alt,
    sortOrder: typeof input.sortOrder === "number" ? input.sortOrder : media.sortOrder,
  });
  if (input.cover) {
    const draft = parseDraft(row.draftJson);
    draft.coverMediaId = media.id;
    await store().saveStoryProfile({ ...row, draftJson: JSON.stringify(draft), updatedAt: new Date().toISOString() });
  }
  return { id: media.id };
}

export async function readLoveStoryMedia(user: PublicMember, mediaId: string) {
  await requireMember(user);
  const media = await store().getStoryMedia(mediaId);
  if (!media) throw new Error("Photograph not found.");
  const row = await store().getStoryProfile(media.profileId);
  if (!row) throw new Error("Photograph not found.");
  const link = await getCoupleLinkById(row.coupleLinkId);
  const owner = link && (link.userAId === user.id || link.userBId === user.id) && link.status === "active";
  if (owner) return media;
  if (!liveVisible(row)) throw new Error("Photograph not found.");
  const live = parseDraft(row.liveJson);
  if (!live.mediaIds.includes(media.id) && live.coverMediaId !== media.id) throw new Error("Photograph not found.");
  return media;
}

export async function commentOnLoveStory(user: PublicMember, profileId: string, body: string) {
  await requireMember(user);
  const text = clip(body, 500);
  if (!text) throw new Error("Write an encouragement.");
  const opened = await openLoveStory(user, profileId);
  const comment = await store().saveStoryComment({
    id: randomUUID(),
    profileId,
    userId: user.id,
    body: text,
    status: "visible",
    createdAt: new Date().toISOString(),
  });
  const row = await store().getStoryProfile(profileId);
  const link = row ? await getCoupleLinkById(row.coupleLinkId) : null;
  if (link && link.userAId !== user.id && link.userBId !== user.id) {
    await notifySpouse(link.userAId, link.id, "stories-comment", `stories-comment:${comment.id}:${link.userAId}`, "An encouraging note", "Someone left an encouraging note on your love story.", `/couples/community/stories/${profileId}`);
    await notifySpouse(link.userBId, link.id, "stories-comment", `stories-comment:${comment.id}:${link.userBId}`, "An encouraging note", "Someone left an encouraging note on your love story.", `/couples/community/stories/${profileId}`);
  }
  void opened;
  return openLoveStory(user, profileId);
}

export async function reactToLoveStory(user: PublicMember, profileId: string, kind: string) {
  await requireMember(user);
  if (kind !== "celebrate" && kind !== "pray") throw new Error("Choose celebrate or pray.");
  await openLoveStory(user, profileId);
  await store().toggleStoryReaction({
    id: randomUUID(),
    profileId,
    userId: user.id,
    kind,
    createdAt: new Date().toISOString(),
  });
  return openLoveStory(user, profileId);
}

export async function reportLoveStory(user: PublicMember, targetType: string, targetId: string, reason: string) {
  await requireMember(user);
  if (targetType !== "profile" && targetType !== "comment" && targetType !== "photo") throw new Error("Choose what to report.");
  await store().saveStoryReport({
    id: randomUUID(),
    targetType,
    targetId,
    userId: user.id,
    reason: clip(reason, 300) || "Please review this.",
    status: "open",
    createdAt: new Date().toISOString(),
  });
  return { reported: true };
}

export async function saveAnniversaryOptIn(user: PublicMember, input: { shareMonthDay: boolean; shareYear: boolean; shareDuration: boolean }) {
  const { link } = await ownProfile(user);
  if (!link.anniversaryDate) throw new Error("Add your wedding date on your profile before sharing an anniversary.");
  await store().saveStoryOptIn({
    id: randomUUID(),
    coupleLinkId: link.id,
    userId: user.id,
    shareMonthDay: input.shareMonthDay === true,
    shareYear: input.shareYear === true,
    shareDuration: input.shareDuration === true,
    updatedAt: new Date().toISOString(),
  });
  const optIns = await store().listStoryOptIns(link.id);
  const both = [link.userAId, link.userBId].every((id) => optIns.some((row) => row.userId === id && row.shareMonthDay));
  const partnerId = partnerIdFromLink(link, user.id);
  if (both && partnerId) {
    await notifySpouse(partnerId, link.id, "stories-anniversary", `stories-anniversary:${link.id}:${partnerId}`, "Your anniversary can be celebrated", "Both of you chose to share an anniversary in Our Love Stories.", "/couples/community/stories");
  }
  return { saved: true, both };
}

export async function respondToSpotlight(user: PublicMember, spotlightId: string, accept: boolean) {
  const { link } = await ownProfile(user);
  const spotlights = await store().listStorySpotlights();
  const row = spotlights.find((item) => item.id === spotlightId);
  const profile = row ? await store().getStoryProfile(row.profileId) : null;
  if (!row || !profile || profile.coupleLinkId !== link.id) throw new Error("Spotlight invitation not found.");
  if (!accept) {
    await store().saveStorySpotlight({ ...row, status: "declined" });
    return { status: "declined" };
  }
  const accepted = Array.from(new Set([...(JSON.parse(row.acceptedJson) as string[]), user.id]));
  const both = [link.userAId, link.userBId].every((id) => accepted.includes(id));
  await store().saveStorySpotlight({
    ...row,
    acceptedJson: JSON.stringify(accepted),
    status: both ? "accepted" : row.status,
  });
  return { status: both ? "accepted" : "invited" };
}

export async function listStoriesForLeader(user: PublicMember) {
  await requireLeader(user);
  const profiles = await store().listStoryProfiles();
  const published: { id: string; status: string; names: string[]; hasLive: boolean }[] = [];
  for (const row of profiles) {
    if (!row.liveJson && row.status === "draft") continue;
    const people = await namesFor(row.coupleLinkId);
    published.push({ id: row.id, status: row.status, names: people?.names ?? [], hasLive: Boolean(row.liveJson) });
  }
  return {
    profiles: published.filter((row) => row.status !== "draft"),
    reports: await store().listStoryReports(),
    spotlights: await store().listStorySpotlights(),
  };
}

export async function moderateLoveStory(user: PublicMember, input: Record<string, unknown>) {
  await requireLeader(user);
  const action = String(input.action ?? "");
  if (action === "hide-comment" || action === "remove-comment") {
    const updated = await store().updateStoryComment(String(input.commentId ?? ""), action === "remove-comment" ? "removed" : "hidden");
    if (!updated) throw new Error("Comment not found.");
    return { ok: true };
  }
  if (action === "resolve-report") {
    await store().updateStoryReport(String(input.reportId ?? ""), "resolved");
    return { ok: true };
  }
  if (action === "unpublish") {
    const row = await store().getStoryProfile(String(input.profileId ?? ""));
    if (!row || !row.liveJson) throw new Error("Only a published story can be withdrawn by a leader.");
    await store().saveStoryProfile({ ...row, status: "withdrawn", updatedAt: new Date().toISOString() });
    return { ok: true };
  }
  if (action === "spotlight-invite") {
    const row = await store().getStoryProfile(String(input.profileId ?? ""));
    if (!row || row.status !== "published") throw new Error("A couple must publish their story before a spotlight.");
    const spotlight = await store().saveStorySpotlight({
      id: randomUUID(),
      profileId: row.id,
      status: "invited",
      intro: clip(input.intro, 400),
      testimony: clip(input.testimony, 800),
      wisdom: clip(input.wisdom, 400),
      publishAt: null,
      acceptedJson: "[]",
      createdAt: new Date().toISOString(),
    });
    const link = await getCoupleLinkById(row.coupleLinkId);
    if (link) {
      await notifySpouse(link.userAId, link.id, "stories-spotlight", `stories-spotlight:${spotlight.id}:${link.userAId}`, "A Couple Spotlight invitation", "A leader invited you to be featured. Nothing is featured until you both agree.", "/couples/community/stories/edit");
      await notifySpouse(link.userBId, link.id, "stories-spotlight", `stories-spotlight:${spotlight.id}:${link.userBId}`, "A Couple Spotlight invitation", "A leader invited you to be featured. Nothing is featured until you both agree.", "/couples/community/stories/edit");
    }
    return { id: spotlight.id };
  }
  if (action === "spotlight-schedule") {
    const spotlights = await store().listStorySpotlights();
    const row = spotlights.find((item) => item.id === String(input.spotlightId ?? ""));
    if (!row || row.status !== "accepted") throw new Error("Both spouses must accept before this can be scheduled.");
    const publishAt = new Date(String(input.publishAt ?? ""));
    if (Number.isNaN(publishAt.getTime())) throw new Error("Choose a publication time.");
    await store().saveStorySpotlight({ ...row, status: "scheduled", publishAt: publishAt.toISOString() });
    return { ok: true };
  }
  throw new Error("Unknown moderation action.");
}
