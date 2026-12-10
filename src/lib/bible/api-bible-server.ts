import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";
import { enforceRateLimit } from "@/lib/rate-limit-server";
import {
  bibleGatewayPassageUrl,
  getBibleTranslation,
  isApiBibleTranslation,
  type ApiBibleTranslationId,
  type BibleTranslationId,
} from "@/lib/bible/bible-translations";
import type { BiblePassageResult } from "@/lib/bible/passage-types";
import {
  API_BIBLE_MONTHLY_ALLOWANCE,
  apiBibleCopyrightedEnabled,
  apiBiblePassageTarget,
  bibleUsagePeriod,
  bibleUsageWarning,
  versesFromApiBibleHtml,
} from "@/lib/bible/api-bible-passage";

const API_ROOT = "https://rest.api.bible/v1";
const CACHE_MS = 14 * 24 * 60 * 60 * 1000;
const EDITION_FRESH_MS = 7 * 24 * 60 * 60 * 1000;
const EDITION_MISS_MS = 6 * 60 * 60 * 1000;
const inFlight = new Map<string, Promise<BiblePassageResult>>();

type EditionRow = { abbreviation: string; bibleId: string; name: string; copyright: string; checkedAt: Date };

function unavailable(reference: string, translationId: BibleTranslationId, reason: string): BiblePassageResult {
  const meta = getBibleTranslation(translationId);
  return {
    kind: "unavailable",
    reference,
    translationId,
    translationLabel: meta.label,
    externalUrl: bibleGatewayPassageUrl(reference, translationId),
    reason,
  };
}

function presentPassage(input: {
  reference: string;
  translationId: ApiBibleTranslationId;
  verses: { verse: number; text: string }[];
  copyright: string;
  fumsToken?: string;
}): BiblePassageResult {
  const meta = getBibleTranslation(input.translationId);
  const body = input.verses.map((verse) => `${verse.verse} ${verse.text}`).join("\n");
  return {
    kind: "inApp",
    reference: input.reference,
    translationId: input.translationId,
    translationLabel: meta.label,
    verses: input.verses,
    copyright: input.copyright,
    fumsToken: input.fumsToken,
    provider: "api.bible",
    copyText: `${input.reference} (${meta.label})\n\n${body}\n\n${input.copyright}`,
  };
}

async function reserveRequest(monthKey: string) {
  const rows = await prisma.$queryRaw<{ requestCount: number }[]>`
    INSERT INTO "BibleApiUsageMonth" ("monthKey", "requestCount", "updatedAt")
    VALUES (${monthKey}, 1, NOW())
    ON CONFLICT ("monthKey") DO UPDATE
    SET "requestCount" = "BibleApiUsageMonth"."requestCount" + 1,
        "updatedAt" = NOW()
    WHERE "BibleApiUsageMonth"."requestCount" < ${API_BIBLE_MONTHLY_ALLOWANCE}
    RETURNING "requestCount"
  `;
  const count = rows[0]?.requestCount;
  if (!count) return { allowed: false as const, count: API_BIBLE_MONTHLY_ALLOWANCE };
  const warning = bibleUsageWarning(count);
  if (warning === "90") {
    await prisma.bibleApiUsageMonth.updateMany({ where: { monthKey, warned90At: null }, data: { warned90At: new Date() } });
  } else if (warning === "75") {
    await prisma.bibleApiUsageMonth.updateMany({ where: { monthKey, warned75At: null }, data: { warned75At: new Date() } });
  }
  return { allowed: true as const, count };
}

async function apiGet(path: string) {
  const key = process.env.API_BIBLE_KEY?.trim();
  if (!key) return { ok: false as const, status: 0, body: null };
  const response = await fetch(`${API_ROOT}${path}`, {
    headers: { "api-key": key, Accept: "application/json" },
    cache: "no-store",
  });
  const body = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, body };
}

async function loadEditions(monthKey: string): Promise<Map<string, EditionRow> | "quota" | "unavailable"> {
  const stored = await prisma.bibleApiEdition.findMany();
  const fresh = stored.length === 3 && stored.every((row) => {
    const age = Date.now() - row.checkedAt.getTime();
    return row.bibleId ? age < EDITION_FRESH_MS : age < EDITION_MISS_MS;
  });
  if (fresh) return new Map(stored.map((row) => [row.abbreviation, row]));
  const reserved = await reserveRequest(monthKey);
  if (!reserved.allowed) return "quota";
  const listed = await apiGet("/bibles?language=eng&include-full-details=true");
  if (!listed.ok || !listed.body || !Array.isArray((listed.body as { data?: unknown }).data)) return "unavailable";
  const data = (listed.body as { data: { id?: string; abbreviation?: string; name?: string; copyright?: string }[] }).data;
  const wanted = ["NKJV", "NLT", "AMP"];
  const now = new Date();
  const rows: EditionRow[] = wanted.map((abbreviation) => {
    const match = data.find((row) => String(row.abbreviation ?? "").toUpperCase() === abbreviation);
    return {
      abbreviation,
      bibleId: match?.id?.trim() || "",
      name: match?.name?.trim() || abbreviation,
      copyright: match?.copyright?.trim() || "",
      checkedAt: now,
    };
  });
  await prisma.$transaction(rows.map((row) => prisma.bibleApiEdition.upsert({
    where: { abbreviation: row.abbreviation },
    create: row,
    update: row,
  })));
  return new Map(rows.map((row) => [row.abbreviation, row]));
}

async function readCache(cacheKey: string) {
  const row = await prisma.biblePassageCache.findUnique({ where: { cacheKey } });
  if (!row) return null;
  if (Date.now() - row.fetchedAt.getTime() > CACHE_MS) return null;
  if (!Array.isArray(row.verses)) return null;
  const verses = row.verses.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const verse = Number((item as { verse?: unknown }).verse);
    const text = String((item as { text?: unknown }).text ?? "").trim();
    return text && Number.isFinite(verse) ? [{ verse, text }] : [];
  });
  return verses.length ? { ...row, verses } : null;
}

async function fetchUncached(reference: string, translationId: ApiBibleTranslationId, targetPassageId: string, path: "verses" | "passages" | "chapters", ip: string): Promise<BiblePassageResult> {
  const meta = getBibleTranslation(translationId);
  const burst = await enforceRateLimit(`bible-api:${ip}`, { limit: 30, windowSeconds: 600 });
  const day = await enforceRateLimit(`bible-api-day:${ip}:${bibleUsagePeriod().key}`, { limit: 120, windowSeconds: 86_400 });
  if (!burst.allowed || !day.allowed) {
    return unavailable(reference, translationId, `${meta.label} is pausing new requests from this device. The passage is still ${reference}. Read a public-domain translation here.`);
  }
  const monthKey = bibleUsagePeriod().key;
  const editions = await loadEditions(monthKey);
  if (editions === "quota") {
    return unavailable(reference, translationId, `${meta.label} cannot be loaded because this billing period's ${API_BIBLE_MONTHLY_ALLOWANCE.toLocaleString("en-US")} request allowance is used. ${reference} is still the passage. The allowance resets at 00:00 UTC. This app does not buy a larger plan.`);
  }
  if (editions === "unavailable") {
    return unavailable(reference, translationId, `${meta.label} could not be confirmed with API.Bible. That wording is not shown under another translation's name.`);
  }
  const edition = editions.get(translationId);
  if (!edition?.bibleId) {
    return unavailable(reference, translationId, `This API.Bible account cannot open ${meta.label}. That wording is not replaced.`);
  }
  const reserved = await reserveRequest(monthKey);
  if (!reserved.allowed) {
    return unavailable(reference, translationId, `${meta.label} cannot be loaded because this billing period's ${API_BIBLE_MONTHLY_ALLOWANCE.toLocaleString("en-US")} request allowance is used. ${reference} is still the passage. The allowance resets at 00:00 UTC. This app does not buy a larger plan.`);
  }
  const params = new URLSearchParams({
    "content-type": "html",
    "include-notes": "false",
    "include-titles": "false",
    "include-chapter-numbers": "false",
    "include-verse-numbers": "true",
    "fums-version": "3",
  });
  const listed = await apiGet(`/bibles/${edition.bibleId}/${path}/${encodeURIComponent(targetPassageId)}?${params.toString()}`);
  const data = listed.body && typeof listed.body === "object" ? (listed.body as { data?: { bibleId?: string; reference?: string; content?: string; copyright?: string }; meta?: { fumsToken?: string } }).data : undefined;
  const metaToken = listed.body && typeof listed.body === "object" ? (listed.body as { meta?: { fumsToken?: string } }).meta?.fumsToken : undefined;
  if (!listed.ok || !data || data.bibleId !== edition.bibleId) {
    return unavailable(reference, translationId, `API.Bible did not return ${meta.label}. That wording is not shown under another translation's name.`);
  }
  const verses = versesFromApiBibleHtml(String(data.content ?? ""));
  if (!verses.length) {
    return unavailable(reference, translationId, `${meta.label} did not include text for this passage.`);
  }
  const copyright = String(data.copyright || edition.copyright || "").trim();
  if (!copyright) {
    return unavailable(reference, translationId, `${meta.label} did not include its copyright notice, so the wording is not shown.`);
  }
  const shownReference = String(data.reference || reference).trim();
  await prisma.biblePassageCache.upsert({
    where: { cacheKey: `${translationId}:${targetPassageId}` },
    create: {
      cacheKey: `${translationId}:${targetPassageId}`,
      translationId,
      passageId: targetPassageId,
      reference: shownReference,
      verses,
      copyright,
      bibleId: edition.bibleId,
      fetchedAt: new Date(),
    },
    update: { reference: shownReference, verses, copyright, bibleId: edition.bibleId, fetchedAt: new Date() },
  });
  return presentPassage({
    reference: shownReference,
    translationId,
    verses,
    copyright,
    fumsToken: metaToken?.trim() || undefined,
  });
}

export async function fetchApiBiblePassage(reference: string, translationId: BibleTranslationId, ip: string): Promise<BiblePassageResult> {
  if (!isApiBibleTranslation(translationId)) {
    return unavailable(reference, translationId, getBibleTranslation(translationId).licenseNote);
  }
  const meta = getBibleTranslation(translationId);
  if (!apiBibleCopyrightedEnabled()) {
    return unavailable(reference, translationId, meta.licenseNote);
  }
  if (!process.env.API_BIBLE_KEY?.trim() || !useDatabase()) {
    return unavailable(reference, translationId, `${meta.label} is not available from this server yet. The passage is still ${reference}.`);
  }
  const target = apiBiblePassageTarget(reference);
  if (!target) return unavailable(reference, translationId, "This reference could not be read. Choose the passage again.");
  const cacheKey = `${translationId}:${target.passageId}`;
  const cached = await readCache(cacheKey);
  if (cached) {
    return presentPassage({
      reference: cached.reference,
      translationId,
      verses: cached.verses,
      copyright: cached.copyright,
    });
  }
  const existing = inFlight.get(cacheKey);
  if (existing) return existing;
  const pending = fetchUncached(reference, translationId, target.passageId, target.path, ip).finally(() => {
    inFlight.delete(cacheKey);
  });
  inFlight.set(cacheKey, pending);
  return pending;
}

export async function bibleApiUsageReport(now = new Date()) {
  const period = bibleUsagePeriod(now);
  if (!useDatabase()) {
    return {
      monthKey: period.key,
      provisional: period.provisional,
      billingDay: period.billingDay,
      resetsAt: period.resetsAt,
      requestCount: 0,
      allowance: API_BIBLE_MONTHLY_ALLOWANCE,
      warning: "none" as const,
      copyrightedEnabled: apiBibleCopyrightedEnabled(),
      warned75At: null,
      warned90At: null,
    };
  }
  const row = await prisma.bibleApiUsageMonth.findUnique({ where: { monthKey: period.key } });
  const requestCount = row?.requestCount ?? 0;
  return {
    monthKey: period.key,
    provisional: period.provisional,
    billingDay: period.billingDay,
    resetsAt: period.resetsAt,
    requestCount,
    allowance: API_BIBLE_MONTHLY_ALLOWANCE,
    warning: bibleUsageWarning(requestCount),
    copyrightedEnabled: apiBibleCopyrightedEnabled(),
    warned75At: row?.warned75At?.toISOString() ?? null,
    warned90At: row?.warned90At?.toISOString() ?? null,
  };
}
