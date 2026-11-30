import fs from "node:fs";
import path from "node:path";
import type { APIRequestContext, BrowserContext } from "@playwright/test";

type CookieFile = {
  sessions?: { key?: string; email?: string; cookie?: string }[];
};

export function loadStagingQaCookieFile(): CookieFile | null {
  const cookiePath = path.join(process.cwd(), "data", "staging-qa-session-cookies.json");
  if (!fs.existsSync(cookiePath)) return null;
  return JSON.parse(fs.readFileSync(cookiePath, "utf8")) as CookieFile;
}

export function sessionTokenForKey(parsed: CookieFile | null, key: string): string | null {
  const entry = parsed?.sessions?.find((s) => s.key === key);
  const raw = entry?.cookie?.trim() ?? "";
  if (!raw) return null;
  if (raw.includes("=")) return raw.split("=")[1]?.split(";")[0] ?? null;
  return raw;
}

export async function applyStagingSessionCookie(
  context: BrowserContext,
  baseURL: string,
  key: string,
) {
  const token = sessionTokenForKey(loadStagingQaCookieFile(), key);
  if (!token) return false;
  const hostname = new URL(baseURL).hostname;
  await context.addCookies([
    {
      name: "shanah_session",
      value: token,
      domain: hostname,
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
    },
  ]);
  return true;
}

export async function refreshStagingSession(
  request: APIRequestContext,
  baseURL: string,
  key: string,
  parsed: CookieFile | null,
): Promise<string | null> {
  const pass = process.env.STAGING_QA_ROUND1_PASSWORD?.trim();
  const entry = parsed?.sessions?.find((s) => s.key === key);
  if (!pass || !entry?.email) return null;
  const res = await request.post(`${baseURL}/api/auth`, {
    data: { action: "signin", email: entry.email, password: pass },
  });
  if (!res.ok()) return null;
  for (const h of res.headersArray()) {
    if (h.name.toLowerCase() === "set-cookie" && h.value.startsWith("shanah_session=")) {
      return h.value.split(";")[0]?.split("=")[1] ?? null;
    }
  }
  return null;
}