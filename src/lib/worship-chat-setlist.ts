import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";

const origins = new Set(["https://shanahcity.org", "https://www.shanahcity.org", "https://shanah-city.vercel.app"]);

function serviceLink(raw: string) {
  try {
    const url = new URL(raw, "https://shanahcity.org");
    if (!origins.has(url.origin) || url.username || url.password ||
        !["/worship", "/worship/service"].includes(url.pathname)) return null;
    const date = url.searchParams.get("date") ?? "";
    const time = url.searchParams.get("time") ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
    const instant = new Date(date + "T" + time + ":00Z");
    if (instant.toISOString().slice(0, 10) !== date) return null;
    // These are service wall-clock fields. Do not shift them to the reader's timezone.
    const when = instant.toLocaleString("en-US", {
      weekday: "short", month: "short", day: "numeric", year: "numeric",
      hour: "numeric", minute: "2-digit", timeZone: "UTC",
    });
    return { when, href: "/groups/" + SHANAH_WORSHIP_GROUP_ID + "/setlists?" + new URLSearchParams({ date, time }) };
  } catch {
    return null;
  }
}

/** Parse only the generated template. Leave free-form and malformed messages readable. */
export function parseChatSetlist(body: string) {
  const lines = body.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const header = /^(?:🎵\s*)?Worship plan(?: published)?:\s*(.+)$/i.exec(lines[0] ?? "");
  if (!header || !/^Open (?:setlist(?: & practice)?|service setlist|the planner|full planner)(?: \(tap link\))?:$/i.test(lines[1] ?? "")) return null;
  const link = serviceLink(lines[2]);
  if (!link) return null;
  const songs: { title: string; artist?: string; key?: string }[] = [];
  let more = 0;
  for (const line of lines.slice(3)) {
    const omitted = /^… \+(\d{1,4}) more on the setlist page$/.exec(line);
    if (omitted && line === lines.at(-1)) {
      more = Number(omitted[1]);
      continue;
    }
    const row = /^(\d+)\. (.+)$/.exec(line);
    if (!row || Number(row[1]) !== songs.length + 1) return null;
    const keyIndex = row[2].lastIndexOf(" · ");
    const name = keyIndex < 0 ? row[2] : row[2].slice(0, keyIndex);
    const [title, ...artist] = name.split(" — ");
    songs.push({ title, artist: artist.join(" — "), key: keyIndex < 0 ? undefined : row[2].slice(keyIndex + 3) });
  }
  return { ...link, name: header[1], songs, total: songs.length + more };
}

export function chatScheduleAction(body: string) {
  const match = /^((?:📅 New schedule|✏️ Schedule updated)[\s\S]+?)\s+Open service setlist:\s*(\S+)$/i.exec(body);
  const link = match && serviceLink(match[2]);
  return link && match ? { text: match[1], href: link.href } : null;
}
