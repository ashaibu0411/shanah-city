import { randomUUID } from "crypto";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import {
  BIRTHDAY_AUTHOR,
  DEFAULT_BIRTHDAY_MESSAGES,
  LOCAL_PARISH_CAMPUS,
  birthdayPublishingEnabled,
  buildCelebrationContent,
  celebrationDate,
  celebrationDisplayName,
  chooseBirthdayMessage,
  denverDateKey,
  describeBirthdayPublisher,
  parseBirthdayCelebration,
  parishEligibility,
  automaticCelebrationShare,
  planBirthdayCelebrations,
  profileBirthdayMissing,
  upcomingCelebrationEntries,
  validBirthday,
  type BirthdayPerson,
  type BirthdayTemplate,
  type Feb29Policy,
  type ParishStanding,
} from "@/lib/birthday-center";
import { canUseDelegatedPermission } from "@/lib/delegated-permissions-server";
import { prisma } from "@/lib/db";
import { denverIsoDate } from "@/lib/finance-team/periods";
import { recordPushInboxItem } from "@/lib/push-inbox-server";
import { cancelPendingBirthdayProfileReminder, profileCampaignView } from "@/lib/birthday-profile-campaign-server";
import {
  BirthdayEntryError,
  birthdayEntryMessage,
  birthdaySourceLabel,
  planAdministrativeBirthday,
  planMemberBirthdayUpdate,
} from "@/lib/birthday-admin-entry";
import type { PublicMember } from "@/lib/auth-types";

export async function canManageBirthdays(user: Pick<PublicMember, "id"> | null) {
  if (!user) return false;
  if (await isSeniorPastorUser(user.id)) return true;
  return canUseDelegatedPermission(user as PublicMember, "birthdays.manage");
}

export async function readBirthdayPreferences(userId: string) {
  const row = await prisma.memberBirthday.findUnique({ where: { userId } });
  return {
    month: row?.month ?? null,
    day: row?.day ?? null,
    shareInCommunity: row?.shareInCommunity ?? false,
    notifyInApp: row?.notifyInApp ?? false,
    isMinor: row?.isMinor ?? false,
    guardianConsent: row?.guardianConsent ?? false,
    privacyException: row?.privacyException ?? false,
    celebrationPolicy: row?.celebrationPolicy ?? null,
    informationSource: row?.informationSource ?? null,
    complete: !profileBirthdayMissing(row?.month, row?.day),
  };
}

export async function saveOwnBirthday(
  userId: string,
  input: {
    month: number;
    day: number;
    notifyInApp?: boolean;
    isMinor?: boolean;
  },
) {
  if (!validBirthday(input.month, input.day)) {
    throw new Error("Birth month and day are required.");
  }
  const current = await prisma.memberBirthday.findUnique({ where: { userId } });
  const member = await prisma.user.findUnique({
    where: { id: userId },
    select: { campusId: true, participationType: true, name: true, displayName: true },
  });
  const plan = planMemberBirthdayUpdate({
    campusId: member?.campusId ?? "",
    participationType: member?.participationType ?? "member",
    current,
    month: input.month,
    day: input.day,
    notifyInApp: input.notifyInApp,
    isMinor: input.isMinor,
  });
  if (!plan.ok) throw new Error(birthdayEntryMessage(plan.reason));
  const saved = await prisma.memberBirthday.upsert({
    where: { userId },
    create: { userId, ...plan.write },
    update: plan.write,
  });
  if (plan.audit) {
    const name = member ? celebrationDisplayName(member) : "Member";
    await audit(userId, plan.audit.action, `${name}: ${plan.audit.previousValue} updated to ${plan.audit.newValue}.`, {
      subjectUserId: userId,
      previousValue: plan.audit.previousValue,
      newValue: plan.audit.newValue,
      informationSource: plan.audit.informationSource,
    });
  }
  await cancelPendingBirthdayProfileReminder(userId);
  return readBirthdayPreferences(saved.userId);
}

function standingOf(value: string | undefined): ParishStanding {
  if (value === "inactive" || value === "suspended") return value;
  return "active";
}

function policyOf(value: string | undefined): Feb29Policy {
  if (value === "february-28" || value === "skip") return value;
  return "march-1";
}

async function audit(
  actorId: string,
  action: string,
  detail: string,
  extra?: { subjectUserId?: string; previousValue?: string; newValue?: string; informationSource?: string },
) {
  await prisma.birthdayAuditEvent.create({
    data: { actorId, action, detail, ...extra },
  });
}

async function loadCenterRecords() {
  const [users, birthdays, standings, templates, settings, celebrations, audits] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        name: true,
        displayName: true,
        email: true,
        phone: true,
        campusId: true,
        participationType: true,
        avatarUrl: true,
        pushEnabled: true,
      },
    }),
    prisma.memberBirthday.findMany(),
    prisma.memberParishStanding.findMany(),
    prisma.birthdayMessageTemplate.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.birthdaySetting.findMany(),
    prisma.birthdayCelebration.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.birthdayAuditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
  ]);
  return { users, birthdays, standings, templates, settings, celebrations, audits };
}

function peopleFrom(records: Awaited<ReturnType<typeof loadCenterRecords>>): BirthdayPerson[] {
  const birthdays = new Map(records.birthdays.map((row) => [row.userId, row]));
  const standings = new Map(records.standings.map((row) => [row.userId, row.standing]));
  return records.users.map((user) => {
    const birthday = birthdays.get(user.id);
    return {
      userId: user.id,
      name: user.name,
      displayName: user.displayName,
      email: user.email,
      phone: user.phone,
      campusId: user.campusId,
      participationType: user.participationType,
      standing: standingOf(standings.get(user.id)),
      month: birthday?.month ?? null,
      day: birthday?.day ?? null,
      shareInCommunity: birthday?.shareInCommunity ?? false,
      notifyInApp: birthday?.notifyInApp ?? false,
      isMinor: birthday?.isMinor ?? false,
      guardianConsent: birthday?.guardianConsent ?? false,
      privacyException: birthday?.privacyException ?? false,
      informationSource: birthday?.informationSource ?? null,
      avatarUrl: user.avatarUrl,
      pushEnabled: user.pushEnabled,
    };
  });
}

function templatesFrom(rows: { id: string; body: string; active: boolean }[]): BirthdayTemplate[] {
  if (!rows.length) {
    return DEFAULT_BIRTHDAY_MESSAGES.map((body, index) => ({ id: `m${String(index + 1).padStart(2, "0")}`, body, active: true }));
  }
  return rows;
}

export async function birthdayCenterSnapshot(today = denverIsoDate()) {
  const records = await loadCenterRecords();
  const people = peopleFrom(records);
  const settings = new Map(records.settings.map((row) => [row.key, row.value]));
  const policy = policyOf(settings.get("feb29"));
  const paused = settings.get("paused") === "true";
  const year = Number(today.slice(0, 4));
  const described = people.map((person) => {
    const parish = parishEligibility(person);
    const date = person.month && person.day ? celebrationDate(person.month, person.day, year, policy) : null;
    return {
      userId: person.userId,
      name: celebrationDisplayName(person),
      email: person.email ?? null,
      phone: person.phone ?? null,
      informationSource: person.informationSource ?? null,
      campusId: person.campusId,
      participationType: person.participationType,
      standing: person.standing,
      month: person.month,
      day: person.day,
      shareInCommunity: person.shareInCommunity,
      notifyInApp: person.notifyInApp,
      isMinor: person.isMinor,
      guardianConsent: person.guardianConsent,
      privacyException: person.privacyException,
      eligible: parish.ok,
      reason: parish.ok ? "eligible" : parish.reason,
      celebrationDate: date,
    };
  });
  const names = new Map(people.map((person) => [person.userId, celebrationDisplayName(person)]));
  const localMembers = described.filter((person) => person.campusId === LOCAL_PARISH_CAMPUS && person.participationType === "member");
  const withBirthday = described.filter((person) => person.month && person.day);
  return {
    today,
    publishing: birthdayPublishingEnabled(today),
    paused,
    policy,
    publisher: {
      ...describeBirthdayPublisher({
        today,
        now: new Date(),
        paused,
        lastAutomaticRunAt: settings.get("lastAutomaticRunAt") ?? null,
        lastAutomaticRunStatus: settings.get("lastAutomaticRunStatus") ?? null,
        lastSuccessfulRunAt: settings.get("lastSuccessfulRunAt") ?? null,
      }),
      upcoming: upcomingCelebrationEntries(people, today, policy).slice(0, 8),
    },
    templates: templatesFrom(records.templates).map((template) => ({
      ...template,
      sortOrder: records.templates.find((row) => row.id === template.id)?.sortOrder ?? 0,
    })),
    people: described,
    stats: {
      members: described.length,
      localMembers: localMembers.length,
      withBirthday: withBirthday.length,
      missingBirthday: described.length - withBirthday.length,
      privacyExceptions: described.filter((person) => person.privacyException).length,
      eligible: described.filter((person) => person.eligible).length,
    },
    celebrations: records.celebrations.map((row) => ({
      id: row.id,
      userId: row.userId,
      year: row.year,
      status: row.status,
      displayName: row.displayName,
      reason: row.reason,
      attemptCount: row.attemptCount,
      attemptedAt: row.attemptedAt?.toISOString() ?? null,
      publishedAt: row.publishedAt?.toISOString() ?? null,
    })),
    audits: records.audits.map((row) => ({
      id: row.id,
      actorId: row.actorId,
      actorName: names.get(row.actorId) ?? (row.actorId === "cron" ? "Scheduled reminder" : "Administrator"),
      action: row.action,
      detail: row.detail,
      subjectUserId: row.subjectUserId,
      memberName: row.subjectUserId ? names.get(row.subjectUserId) ?? "Member" : null,
      previousValue: row.previousValue,
      newValue: row.newValue,
      informationSource: row.informationSource,
      createdAt: row.createdAt.toISOString(),
    })),
    profileCampaign: await profileCampaignView(people),
  };
}

export async function previewCelebration(actorId: string, userId: string, today = denverIsoDate()) {
  const snapshot = await birthdayCenterSnapshot(today);
  const person = snapshot.people.find((entry) => entry.userId === userId);
  if (!person) return { error: "Member not found." as const };
  const template = chooseBirthdayMessage(snapshot.templates, [], `${person.userId}:preview`);
  const card = person.month && person.day
    ? parseBirthdayCelebration(buildCelebrationContent(person.name, template.body))
    : null;
  await audit(actorId, "preview", `Previewed ${person.name}. Nothing was published.`);
  return {
    person,
    blocked: birthdayPublishingEnabled(today) ? null : "disabled_until_2027-01-01",
    skipped: person.eligible ? null : person.reason,
    card,
    wouldPublish: Boolean(person.eligible && person.celebrationDate === today && birthdayPublishingEnabled(today)),
  };
}

export async function publishBirthdayRun(input: {
  actorId: string;
  mode: "automatic" | "manual";
  manualUserId?: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const today = denverIsoDate(now);
  const hour = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    hour: "numeric",
    hourCycle: "h23",
  }).format(now));
  if (!birthdayPublishingEnabled(today)) {
    if (input.mode === "manual") await audit(input.actorId, "publish_blocked", "Manual publishing is off until January 1, 2027.");
    else await rememberLaunchWatch(now, today);
    return { published: 0, failed: 0, blocked: "disabled_until_2027-01-01" as const, posts: [] as string[] };
  }

  const records = await loadCenterRecords();
  const settings = new Map(records.settings.map((row) => [row.key, row.value]));
  const policy = policyOf(settings.get("feb29"));
  const people = peopleFrom(records);
  const year = Number(today.slice(0, 4));
  const plan = planBirthdayCelebrations({
    today,
    hour,
    paused: settings.get("paused") === "true",
    policy,
    mode: input.mode,
    manualUserId: input.manualUserId,
    templates: templatesFrom(records.templates),
    usedTemplateIds: records.celebrations.filter((row) => row.year === year && row.templateId).map((row) => row.templateId!),
    existing: records.celebrations.map((row) => ({ userId: row.userId, year: row.year, status: row.status })),
    people,
  });
  if (plan.blocked === "outside_schedule") {
    return { published: 0, failed: 0, blocked: plan.blocked, posts: [] as string[] };
  }
  if (plan.blocked === "paused" && input.mode === "automatic") {
    await rememberAutomaticRun(now, "paused", false);
    return { published: 0, failed: 0, blocked: "paused" as const, posts: [] as string[] };
  }
  if (plan.blocked) {
    await audit(input.actorId, "publish_blocked", plan.blocked);
    return { published: 0, failed: 0, blocked: plan.blocked, posts: [] as string[] };
  }

  const posts: string[] = [];
  let failed = 0;
  for (const planned of plan.posts) {
    const fresh = await prisma.memberBirthday.findUnique({ where: { userId: planned.userId } });
    const user = await prisma.user.findUnique({
      where: { id: planned.userId },
      select: { id: true, name: true, displayName: true, campusId: true, participationType: true, avatarUrl: true },
    });
    const standing = await prisma.memberParishStanding.findUnique({ where: { userId: planned.userId } });
    if (!user || !fresh) continue;
    const person: BirthdayPerson = {
      userId: user.id,
      name: user.name,
      displayName: user.displayName,
      campusId: user.campusId,
      participationType: user.participationType,
      standing: standingOf(standing?.standing),
      month: fresh.month,
      day: fresh.day,
      shareInCommunity: fresh.shareInCommunity,
      notifyInApp: fresh.notifyInApp,
      isMinor: fresh.isMinor,
      guardianConsent: fresh.guardianConsent,
      privacyException: fresh.privacyException,
      avatarUrl: user.avatarUrl,
    };
    const sameDay = person.month != null && person.day != null && celebrationDate(person.month, person.day, planned.year, policy) === today;
    const recheck = planBirthdayCelebrations({
      today,
      hour: 7,
      paused: false,
      policy,
      mode: "manual",
      manualUserId: person.userId,
      templates: templatesFrom(records.templates),
      usedTemplateIds: [],
      existing: sameDay ? [] : [{ userId: person.userId, year: planned.year, status: "failed" }],
      people: [person],
    });
    if (!recheck.posts.length) {
      const reason = recheck.skipped[0]?.reason ?? "ineligible";
      if (reason === "not_today" || reason === "duplicate") continue;
      await prisma.birthdayCelebration.upsert({
        where: { userId_year: { userId: person.userId, year: planned.year } },
        create: {
          id: randomUUID(),
          userId: person.userId,
          year: planned.year,
          status: "skipped",
          reason: recheck.skipped[0]?.reason ?? "ineligible",
          displayName: planned.displayName,
          attemptedAt: now,
        },
        update: { status: "skipped", reason: recheck.skipped[0]?.reason ?? "ineligible", attemptedAt: now },
      });
      continue;
    }
    const current = recheck.posts[0];
    try {
      await prisma.$transaction(async (tx) => {
        const existing = await tx.birthdayCelebration.findUnique({
          where: { userId_year: { userId: current.userId, year: current.year } },
        });
        if (existing?.status === "published" || existing?.status === "publishing") {
          throw new Error("duplicate");
        }
        const already = await tx.communityPost.findUnique({ where: { id: current.postId } });
        if (!already) {
          await tx.communityPost.create({
            data: {
              id: current.postId,
              author: BIRTHDAY_AUTHOR,
              authorId: null,
              campusId: LOCAL_PARISH_CAMPUS,
              content: current.content,
              mediaUrl: current.avatarUrl,
              mediaType: current.avatarUrl ? "image" : null,
              mediaItems: [],
              timeAgo: "Today",
              type: "praise",
              reactions: 0,
              createdAt: now,
            },
          });
        }
        if (existing) {
          await tx.birthdayCelebration.update({
            where: { id: existing.id },
            data: {
              status: "published",
              postId: current.postId,
              templateId: current.templateId,
              displayName: current.displayName,
              reason: null,
              attemptedAt: now,
              publishedAt: now,
              attemptCount: (existing?.attemptCount ?? 0) + 1,
            },
          });
        } else {
          await tx.birthdayCelebration.create({
            data: {
              id: randomUUID(),
              userId: current.userId,
              year: current.year,
              status: "published",
              postId: current.postId,
              templateId: current.templateId,
              displayName: current.displayName,
              attemptedAt: now,
              publishedAt: now,
              attemptCount: 1,
            },
          });
        }
      });
      posts.push(current.postId);
      if (current.notifyInApp) {
        await recordPushInboxItem(
          current.userId,
          { title: "Happy birthday", body: "Your church family can celebrate with you in Community today.", url: "/community" },
          `birthday-inbox:${current.year}:${current.userId}`,
        );
      }
      await audit(input.actorId, "published", `Published ${current.displayName} for ${current.year}.`);
    } catch (error) {
      const duplicate = error instanceof Error && error.message === "duplicate";
      if (!duplicate) {
        const prior = await prisma.birthdayCelebration.findUnique({
          where: { userId_year: { userId: current.userId, year: current.year } },
        });
        const attempts = (prior?.attemptCount ?? 0) + 1;
        await prisma.birthdayCelebration.upsert({
          where: { userId_year: { userId: current.userId, year: current.year } },
          create: {
            id: randomUUID(),
            userId: current.userId,
            year: current.year,
            status: "failed",
            reason: "publish_failed",
            displayName: current.displayName,
            attemptedAt: now,
            attemptCount: attempts,
          },
          update: { status: "failed", reason: "publish_failed", attemptedAt: now, attemptCount: attempts },
        });
        failed += 1;
        await audit(input.actorId, "publish_failed", `${current.displayName}. Attempt ${attempts}.`, { subjectUserId: current.userId });
      }
    }
  }
  for (const skip of plan.skipped) {
    if (skip.reason === "not_today" || skip.reason === "duplicate" || skip.reason === "feb29_skipped") continue;
    const person = people.find((item) => item.userId === skip.userId);
    if (!person?.month || !person.day) continue;
    const date = celebrationDate(person.month, person.day, year, policy);
    if (date !== today) continue;
    const existing = await prisma.birthdayCelebration.findUnique({
      where: { userId_year: { userId: person.userId, year } },
    });
    if (existing && (existing.status === "published" || existing.status === "publishing" || existing.status === "failed")) continue;
    if (existing?.status === "skipped" && existing.reason === skip.reason) continue;
    const name = celebrationDisplayName(person);
    await prisma.birthdayCelebration.upsert({
      where: { userId_year: { userId: person.userId, year } },
      create: {
        id: randomUUID(),
        userId: person.userId,
        year,
        status: "skipped",
        reason: skip.reason,
        displayName: name,
        attemptedAt: now,
        attemptCount: 0,
      },
      update: { status: "skipped", reason: skip.reason, attemptedAt: now },
    });
    await audit(input.actorId, "skipped", `${name}: ${skip.reason}`, { subjectUserId: person.userId });
  }
  if (input.mode === "automatic") {
    const status = failed > 0 ? "failed" : posts.length > 0 ? "published" : "none_today";
    await rememberAutomaticRun(now, status, failed === 0);
  }
  return { published: posts.length, failed, blocked: null, posts };
}

async function rememberAutomaticRun(now: Date, status: string, successful: boolean) {
  const stamp = now.toISOString();
  await prisma.birthdaySetting.upsert({
    where: { key: "lastAutomaticRunAt" },
    create: { key: "lastAutomaticRunAt", value: stamp, updatedBy: "cron" },
    update: { value: stamp, updatedBy: "cron" },
  });
  await prisma.birthdaySetting.upsert({
    where: { key: "lastAutomaticRunStatus" },
    create: { key: "lastAutomaticRunStatus", value: status, updatedBy: "cron" },
    update: { value: status, updatedBy: "cron" },
  });
  if (!successful) return;
  await prisma.birthdaySetting.upsert({
    where: { key: "lastSuccessfulRunAt" },
    create: { key: "lastSuccessfulRunAt", value: stamp, updatedBy: "cron" },
    update: { value: stamp, updatedBy: "cron" },
  });
}

async function rememberLaunchWatch(now: Date, today: string) {
  const [stamp, status] = await Promise.all([
    prisma.birthdaySetting.findUnique({ where: { key: "lastAutomaticRunAt" } }),
    prisma.birthdaySetting.findUnique({ where: { key: "lastAutomaticRunStatus" } }),
  ]);
  if (stamp?.value && status?.value === "waiting_for_launch" && denverDateKey(new Date(stamp.value)) === today) return;
  await rememberAutomaticRun(now, "waiting_for_launch", false);
}

export async function saveBirthdayTemplate(actorId: string, id: string, body: string) {
  const text = body.trim();
  if (text.length < 12 || text.length > 400) throw new Error("Write a short celebration message.");
  if (/@|phone|years old|\b19\d{2}\b|\b20\d{2}\b/i.test(text)) throw new Error("Keep ages, years, and contact details out of the message.");
  await prisma.birthdayMessageTemplate.update({ where: { id }, data: { body: text, updatedBy: actorId } });
  await audit(actorId, "template", `Updated message ${id}.`);
}

export async function saveBirthdayOperations(actorId: string, input: { policy?: string; paused?: boolean }) {
  if (input.policy) {
    const policy = policyOf(input.policy);
    await prisma.birthdaySetting.upsert({
      where: { key: "feb29" },
      create: { key: "feb29", value: policy, updatedBy: actorId },
      update: { value: policy, updatedBy: actorId },
    });
    await audit(actorId, "feb29", policy);
  }
  if (typeof input.paused === "boolean") {
    await prisma.birthdaySetting.upsert({
      where: { key: "paused" },
      create: { key: "paused", value: input.paused ? "true" : "false", updatedBy: actorId },
      update: { value: input.paused ? "true" : "false", updatedBy: actorId },
    });
    await audit(actorId, input.paused ? "pause" : "resume", input.paused ? "Automation paused." : "Automation resumed.");
  }
}

export async function saveParishStanding(actorId: string, userId: string, standing: string) {
  const next = standingOf(standing);
  if (standing !== "active" && standing !== "inactive" && standing !== "suspended") {
    throw new Error("Choose active, inactive, or suspended.");
  }
  await prisma.memberParishStanding.upsert({
    where: { userId },
    create: { userId, standing: next, updatedBy: actorId },
    update: { standing: next, updatedBy: actorId },
  });
  await audit(actorId, "standing", `${userId} ${next}`);
}

export async function saveGuardianConsent(actorId: string, userId: string, consent: boolean) {
  const row = await prisma.memberBirthday.findUnique({ where: { userId } });
  if (!row) throw new Error("This member has not saved a birthday yet.");
  const member = await prisma.user.findUnique({
    where: { id: userId },
    select: { campusId: true, participationType: true },
  });
  const privacyException = row.privacyException;
  await prisma.memberBirthday.update({
    where: { userId },
    data: {
      guardianConsent: consent,
      privacyException,
      shareInCommunity: automaticCelebrationShare({
        privacyException,
        isMinor: row.isMinor,
        guardianConsent: consent,
        campusId: member?.campusId ?? "",
        participationType: member?.participationType ?? "guest",
      }),
    },
  });
  await audit(actorId, "guardian", `${userId} ${consent ? "granted" : "withdrawn"}`);
}

export async function savePrivacyException(actorId: string, userId: string, exception: boolean) {
  const row = await prisma.memberBirthday.findUnique({ where: { userId } });
  if (!row) throw new Error("This member has not saved a birthday yet.");
  const member = await prisma.user.findUnique({
    where: { id: userId },
    select: { campusId: true, participationType: true },
  });
  await prisma.memberBirthday.update({
    where: { userId },
    data: {
      privacyException: exception,
      shareInCommunity: automaticCelebrationShare({
        privacyException: exception,
        isMinor: row.isMinor,
        guardianConsent: row.guardianConsent,
        campusId: member?.campusId ?? "",
        participationType: member?.participationType ?? "guest",
      }),
    },
  });
  await audit(actorId, exception ? "privacy_exception" : "privacy_exception_cleared", userId);
}

export async function saveAdministrativeBirthday(
  actorId: string,
  input: { userId: string; month: number; day: number; informationSource: string; confirmCorrection?: boolean },
) {
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { id: true, name: true, displayName: true, campusId: true, participationType: true },
  });
  if (!user) throw new Error("Member not found.");
  const current = await prisma.memberBirthday.findUnique({ where: { userId: user.id } });
  const plan = planAdministrativeBirthday({
    participationType: user.participationType,
    campusId: user.campusId,
    current,
    month: input.month,
    day: input.day,
    informationSource: input.informationSource,
    confirmCorrection: input.confirmCorrection,
  });
  if (!plan.ok) {
    throw new BirthdayEntryError(
      birthdayEntryMessage(plan.reason, "previous" in plan ? plan.previous : undefined, { month: input.month, day: input.day }),
      plan.reason,
      "previous" in plan ? plan.previous : undefined,
    );
  }
  if (!plan.unchanged) {
    await prisma.memberBirthday.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...plan.write },
      update: plan.write,
    });
    const source = birthdaySourceLabel(plan.audit.informationSource) ?? "verified records";
    const detail = plan.audit.action === "birthday_corrected"
      ? `${celebrationDisplayName(user)}: ${plan.audit.previousValue} replaced with ${plan.audit.newValue}. Source: ${source}.`
      : `${celebrationDisplayName(user)}: ${plan.audit.newValue} recorded. Source: ${source}.`;
    await audit(actorId, plan.audit.action, detail, {
      subjectUserId: user.id,
      previousValue: plan.audit.previousValue,
      newValue: plan.audit.newValue,
      informationSource: plan.audit.informationSource,
    });
  }
  await cancelPendingBirthdayProfileReminder(user.id);
  return { ok: true as const, unchanged: plan.unchanged, userId: user.id };
}
