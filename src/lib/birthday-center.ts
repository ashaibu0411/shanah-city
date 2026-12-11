export const BIRTHDAY_PUBLISH_ON = "2027-01-01";
export const BIRTHDAY_PUBLISH_HOUR = 7;
export const BIRTHDAY_TIME_ZONE = "America/Denver";
/** UTC hours 13 and 14 cover 7:00 AM Denver in both standard time and daylight time. */
export const BIRTHDAY_CRON_SCHEDULE = "0,5,20,35 13,14 * * *";
const BIRTHDAY_CRON_MINUTES = [0, 5, 20, 35] as const;
export const BIRTHDAY_HEADING = "THERE IS A BIRTHDAY IN THE HOUSE!";
export const BIRTHDAY_INVITATION =
  "The church family is invited to celebrate with wishes, prayers, and thanks.";
export const BIRTHDAY_AUTHOR = "Shanah City";
export const LOCAL_PARISH_CAMPUS = "colorado";

export const BIRTHDAY_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export type Feb29Policy = "march-1" | "february-28" | "skip";
export type ParishStanding = "active" | "inactive" | "suspended";

export const DEFAULT_BIRTHDAY_MESSAGES = [
  "May the Lord bless you and keep you, and give you peace in this new year of life.",
  "We thank God for your life and pray that His joy rests on you today.",
  "Grace and mercy go with you. The church family is glad you are here.",
  "May Christ be your strength and your song as we celebrate you.",
  "The Lord who began a good work in you will carry it on. Happy birthday.",
  "May your home be filled with the peace of God today.",
  "We celebrate the gift of your life and pray heaven's kindness over you.",
  "May the love of Jesus be especially near on your birthday.",
  "Thank you for the way you bless this church. May God bless you in return.",
  "May this year of life draw you closer to the heart of the Father.",
  "The Lord is your light. May His face shine on you today.",
  "We rejoice with you and pray that hope and faith stay strong.",
  "May the faithfulness that has carried you meet you again today.",
  "You are a blessing in the house of the Lord. Happy birthday.",
  "May the Spirit comfort, guide, and gladden you on this special day.",
] as const;

export function birthdayPublishingEnabled(today: string) {
  return today >= BIRTHDAY_PUBLISH_ON;
}

function denverParts(now: Date) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: BIRTHDAY_TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = Object.fromEntries(formatter.formatToParts(now).map((part) => [part.type, part.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

export function denverDateKey(now: Date) {
  const parts = denverParts(now);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function denverWallTimeToUtc(year: number, month: number, day: number, hour: number, minute: number) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  const parts = denverParts(new Date(guess));
  const observed = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return new Date(guess - (observed - guess));
}

function shiftDateKey(key: string, days: number) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Next 7:00 AM America/Denver run that is allowed to publish. Retries stay inside that hour. */
export function nextBirthdayPublishAt(now: Date) {
  const parts = denverParts(now);
  const today = denverDateKey(now);
  if (today >= BIRTHDAY_PUBLISH_ON && parts.hour === BIRTHDAY_PUBLISH_HOUR) {
    const minute = BIRTHDAY_CRON_MINUTES.find((value) => value > parts.minute || (value === parts.minute && parts.second === 0));
    if (minute !== undefined) return denverWallTimeToUtc(parts.year, parts.month, parts.day, BIRTHDAY_PUBLISH_HOUR, minute);
  }
  let key = parts.hour > BIRTHDAY_PUBLISH_HOUR || (parts.hour === BIRTHDAY_PUBLISH_HOUR && (parts.minute > 0 || parts.second > 0))
    ? shiftDateKey(today, 1)
    : today;
  if (key < BIRTHDAY_PUBLISH_ON) key = BIRTHDAY_PUBLISH_ON;
  const [year, month, day] = key.split("-").map(Number);
  return denverWallTimeToUtc(year, month, day, BIRTHDAY_PUBLISH_HOUR, 0);
}

export function birthdayPublisherHeadline(today: string) {
  return birthdayPublishingEnabled(today)
    ? "Automatic birthday celebrations active."
    : "Scheduled to launch January 1, 2027.";
}

export function describeBirthdayPublisher(input: {
  today: string;
  now: Date;
  paused: boolean;
  lastAutomaticRunAt: string | null;
  lastAutomaticRunStatus: string | null;
  lastSuccessfulRunAt: string | null;
}) {
  return {
    schedulerEnabled: true,
    launchDate: BIRTHDAY_PUBLISH_ON,
    publishTime: "7:00 AM",
    timeZone: BIRTHDAY_TIME_ZONE,
    headline: birthdayPublisherHeadline(input.today),
    paused: input.paused,
    nextRunAt: nextBirthdayPublishAt(input.now).toISOString(),
    lastAutomaticRunAt: input.lastAutomaticRunAt,
    lastAutomaticRunStatus: input.lastAutomaticRunStatus,
    lastSuccessfulRunAt: input.lastSuccessfulRunAt,
  };
}

export function upcomingCelebrationEntries(people: BirthdayPerson[], today: string, policy: Feb29Policy) {
  const year = Number(today.slice(0, 4));
  const rows: { userId: string; name: string; celebrationDate: string }[] = [];
  for (const person of people) {
    if (person.month == null || person.day == null) continue;
    if (!parishEligibility(person).ok) continue;
    let date = celebrationDate(person.month, person.day, year, policy);
    if (!date || date < today || date < BIRTHDAY_PUBLISH_ON) {
      date = celebrationDate(person.month, person.day, year + 1, policy);
    }
    if (!date || date < BIRTHDAY_PUBLISH_ON) continue;
    rows.push({ userId: person.userId, name: celebrationDisplayName(person), celebrationDate: date });
  }
  return rows.sort((left, right) => left.celebrationDate.localeCompare(right.celebrationDate) || left.name.localeCompare(right.name));
}

export function validBirthday(month: number, day: number) {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(2024, month - 1, day));
  return probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

/** The member-facing status. This function never creates a post. */
export function birthdayPublishResult(today: string) {
  if (!birthdayPublishingEnabled(today)) {
    return { published: 0, enabled: false, reason: "disabled_until_2027-01-01" as const };
  }
  return { published: 0, enabled: true, reason: "launch_open_no_automatic_send" as const };
}

export function isLeapYear(year: number) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function celebrationDate(month: number, day: number, year: number, policy: Feb29Policy) {
  if (!validBirthday(month, day)) return null;
  if (month === 2 && day === 29 && !isLeapYear(year)) {
    if (policy === "skip") return null;
    if (policy === "february-28") return `${year}-02-28`;
    return `${year}-03-01`;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export type BirthdayPerson = {
  userId: string;
  name: string;
  displayName?: string | null;
  campusId: string;
  participationType: string;
  standing: ParishStanding;
  month: number | null;
  day: number | null;
  shareInCommunity: boolean;
  notifyInApp: boolean;
  isMinor: boolean;
  guardianConsent: boolean;
  privacyException: boolean;
  informationSource?: string | null;
  email?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  pushEnabled?: boolean;
};

export function celebrationDisplayName(person: Pick<BirthdayPerson, "name" | "displayName">) {
  const chosen = (person.displayName || person.name || "").trim().replace(/\s+/g, " ");
  if (!chosen || chosen.includes("@")) return "Member";
  return chosen.slice(0, 80);
}

export function celebrationInitials(name: string) {
  const parts = name.split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return `${first}${last}`.toUpperCase() || "S";
}

/** The member id encoded in a celebration post. One post is created per member. */
export function birthdayCelebrationMemberId(postId: string) {
  const match = /^birthday-\d{4}-(.+)$/.exec(postId);
  const userId = match?.[1]?.trim() ?? "";
  return userId || null;
}

/** Current profile photo. Avatar files stay on the member profile; this only points at them. */
export function celebrationPortraitUrl(userId: string, avatarUrl?: string | null) {
  const trimmed = avatarUrl?.trim() ?? "";
  if (!userId || !trimmed || trimmed.includes("@")) return null;
  if (trimmed.startsWith("avatar:") || trimmed.startsWith("blob:")) {
    return `/api/profile/avatar?userId=${encodeURIComponent(userId)}`;
  }
  if (trimmed.startsWith("/") || trimmed.startsWith("https://")) return trimmed;
  return null;
}

export function parishEligibility(person: BirthdayPerson): { ok: true } | { ok: false; reason: string } {
  const participation = String(person.participationType || "member").toLowerCase();
  if (participation === "guest") return { ok: false, reason: "guest" };
  if (participation === "visitor") return { ok: false, reason: "guest" };
  if (participation !== "member") return { ok: false, reason: "not_member" };
  if (person.standing === "inactive") return { ok: false, reason: "inactive" };
  if (person.standing === "suspended") return { ok: false, reason: "suspended" };
  if (person.campusId === "accra") return { ok: false, reason: "international" };
  if (person.campusId === "online") return { ok: false, reason: "online_only" };
  if (person.campusId !== LOCAL_PARISH_CAMPUS) return { ok: false, reason: "not_local" };
  if (person.month == null || person.day == null || !validBirthday(person.month, person.day)) {
    return { ok: false, reason: "missing_birthday" };
  }
  if (person.isMinor && !person.guardianConsent) return { ok: false, reason: "minor_without_guardian" };
  if (person.privacyException) return { ok: false, reason: "privacy_exception" };
  return { ok: true };
}

export function buildCelebrationContent(name: string, message: string) {
  return [BIRTHDAY_HEADING, name.trim(), message.trim(), BIRTHDAY_INVITATION].join("\n\n");
}

export function isBirthdayCelebrationPost(post: { content?: string | null }) {
  return String(post.content ?? "").startsWith(BIRTHDAY_HEADING);
}

export function parseBirthdayCelebration(content: string) {
  if (!content.startsWith(BIRTHDAY_HEADING)) return null;
  const parts = content.split("\n\n");
  return {
    heading: BIRTHDAY_HEADING,
    name: (parts[1] || "Member").trim(),
    message: (parts[2] || "").trim(),
    invitation: (parts[3] || BIRTHDAY_INVITATION).trim(),
  };
}

export function canSeeBirthdayCelebration(viewer: {
  campusId?: string | null;
  participationType?: string | null;
  admin?: boolean;
} | null) {
  if (!viewer) return false;
  if (viewer.admin) return true;
  return viewer.campusId === LOCAL_PARISH_CAMPUS && String(viewer.participationType || "member") === "member";
}

export type BirthdayTemplate = { id: string; body: string; active: boolean };

function hashSalt(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 33 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export function chooseBirthdayMessage(templates: BirthdayTemplate[], usedIds: string[], salt: string) {
  const active = templates.filter((template) => template.active && template.body.trim());
  const pool = active.length ? active : DEFAULT_BIRTHDAY_MESSAGES.map((body, index) => ({
    id: `default-${index + 1}`,
    body,
    active: true,
  }));
  const unused = pool.filter((template) => !usedIds.includes(template.id));
  const choices = unused.length ? unused : pool;
  return choices[hashSalt(salt) % choices.length];
}

export type CelebrationRecord = { userId: string; year: number; status: string };

export type PlannedCelebration = {
  userId: string;
  year: number;
  displayName: string;
  content: string;
  templateId: string;
  postId: string;
  notifyInApp: boolean;
  avatarUrl: string | null;
};

export function planBirthdayCelebrations(input: {
  today: string;
  hour: number;
  paused: boolean;
  policy: Feb29Policy;
  mode: "automatic" | "manual";
  manualUserId?: string;
  templates: BirthdayTemplate[];
  usedTemplateIds: string[];
  existing: CelebrationRecord[];
  people: BirthdayPerson[];
}) {
  const year = Number(input.today.slice(0, 4));
  if (!birthdayPublishingEnabled(input.today)) {
    return { posts: [] as PlannedCelebration[], skipped: [] as { userId: string; reason: string }[], blocked: "disabled_until_2027-01-01" as const };
  }
  if (input.mode === "automatic" && input.paused) {
    return { posts: [] as PlannedCelebration[], skipped: [] as { userId: string; reason: string }[], blocked: "paused" as const };
  }
  if (input.mode === "automatic" && input.hour !== BIRTHDAY_PUBLISH_HOUR) {
    return { posts: [] as PlannedCelebration[], skipped: [] as { userId: string; reason: string }[], blocked: "outside_schedule" as const };
  }

  const posts: PlannedCelebration[] = [];
  const skipped: { userId: string; reason: string }[] = [];
  const used = [...input.usedTemplateIds];
  const people = input.manualUserId
    ? input.people.filter((person) => person.userId === input.manualUserId)
    : input.people;

  for (const person of people) {
    const parish = parishEligibility(person);
    if (!parish.ok) {
      skipped.push({ userId: person.userId, reason: parish.reason });
      continue;
    }
    const date = celebrationDate(person.month!, person.day!, year, input.policy);
    const prior = input.existing.find((row) => row.userId === person.userId && row.year === year);
    const recoverFailed = input.mode === "manual"
      && prior?.status === "failed"
      && date != null
      && date >= BIRTHDAY_PUBLISH_ON
      && date <= input.today;
    if (!date) {
      skipped.push({ userId: person.userId, reason: "feb29_skipped" });
      continue;
    }
    if (date !== input.today && !recoverFailed) {
      skipped.push({ userId: person.userId, reason: "not_today" });
      continue;
    }
    if (prior && (prior.status === "published" || prior.status === "publishing")) {
      skipped.push({ userId: person.userId, reason: "duplicate" });
      continue;
    }
    const name = celebrationDisplayName(person);
    const template = chooseBirthdayMessage(input.templates, used, `${person.userId}:${year}`);
    used.push(template.id);
    const avatar = celebrationPortraitUrl(person.userId, person.avatarUrl);
    posts.push({
      userId: person.userId,
      year,
      displayName: name,
      content: buildCelebrationContent(name, template.body),
      templateId: template.id,
      postId: `birthday-${year}-${person.userId}`,
      notifyInApp: person.notifyInApp,
      avatarUrl: avatar,
    });
  }

  return { posts, skipped, blocked: null };
}

export function profileBirthdayMissing(month: number | null | undefined, day: number | null | undefined) {
  return !validBirthday(Number(month), Number(day));
}

export const BIRTHDAY_AUTOMATIC_NOTICE =
  "Shanah City celebrates members' birthdays automatically on its private Community page. Your age and birth year will not be displayed. Celebrations begin January 1, 2027.";

export const BIRTHDAY_PRIVACY_ON_FILE =
  "Your birthday will stay private. The church office recorded that request.";

export function birthdayReminderVisible(birthday: { complete?: boolean } | null | undefined) {
  return birthday?.complete === false;
}

/** An explicit privacy checkbox choice, or an exception already stored by the office. */
export function expressedPrivacyRequest(input: {
  celebrationPolicy?: string | null;
  shareInCommunity: boolean;
  isMinor: boolean;
  privacyException?: boolean;
}) {
  if (input.privacyException) return true;
  return input.celebrationPolicy === "chosen" && input.shareInCommunity === false && !input.isMinor;
}

export function automaticCelebrationShare(input: {
  campusId: string;
  participationType: string;
  isMinor: boolean;
  guardianConsent: boolean;
  privacyException: boolean;
}) {
  if (input.privacyException) return false;
  if (input.campusId !== LOCAL_PARISH_CAMPUS) return false;
  if (input.participationType !== "member") return false;
  if (input.isMinor && !input.guardianConsent) return false;
  return true;
}
