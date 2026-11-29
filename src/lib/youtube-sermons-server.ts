import { unstable_cache } from "next/cache";
import { liveVideoConfig } from "@/lib/live-config";
import { getYouTubeVideoWatchUrl } from "@/lib/media-clips-utils";
import { getYouTubeThumbnail } from "@/lib/streams";
import { fetchYouTubeOEmbed } from "@/lib/worship-youtube-utils";
import type { SermonVideo } from "@/lib/youtube-sermons-shared";
import { normalizeChannelSermonList } from "@/lib/youtube-sermons-select";

export type { SermonVideo } from "@/lib/youtube-sermons-shared";
export { formatSermonDate } from "@/lib/youtube-sermons-shared";

const DEFAULT_CHANNEL_ID = "UC4q0d9NgxRREu8kr1kUMDxw";
const SHANAH_YOUTUBE_HANDLE = "ShanahCity";
const MIN_SERMON_SECONDS = 120;
/** Owner-supplied November 13, 2026 completed-service URL: checked against YouTube API before use, never forced to be latest. */
const KNOWN_LIVE_ARCHIVE_IDS = ["-RGc46zoSoo"] as const;

function fetchYouTube(url: string, init?: RequestInit) {
  return fetch(url, { ...init, signal: AbortSignal.timeout(2500) });
}

export function getShanahCityYouTubeChannelId() {
  return liveVideoConfig.youtubeChannelId.trim() || DEFAULT_CHANNEL_ID;
}

export { getShanahCityYouTubeChannelUrl } from "@/lib/youtube-sermons-shared";

function decodeXmlText(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function readEntryTitle(entry: string) {
  const cdata = entry.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>/);
  if (cdata?.[1]) return decodeXmlText(cdata[1].trim());
  const plain = entry.match(/<title>([^<]+)<\/title>/);
  return plain?.[1] ? decodeXmlText(plain[1].trim()) : "";
}

function parseIso8601DurationSeconds(iso: string): number | null {
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  return hours * 3600 + minutes * 60 + seconds;
}

function parseYouTubeChannelFeed(xml: string): SermonVideo[] {
  const entries = xml.split("<entry>").slice(1);

  return entries
    .map((entry) => {
      const id = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
      const title = readEntryTitle(entry);
      const publishedAt = entry.match(/<published>([^<]+)<\/published>/)?.[1]?.trim();
      if (!id || !title || !publishedAt) return null;
      if (entry.includes("/shorts/")) return null;
      if (/^#\s*shorts?\b/i.test(title)) return null;

      return {
        id,
        title,
        publishedAt,
        watchUrl: getYouTubeVideoWatchUrl(id),
        thumbnailUrl: getYouTubeThumbnail(id),
      };
    })
    .filter((video): video is SermonVideo => Boolean(video));
}

async function resolveChannelIdFromHandle(handle: string): Promise<string | null> {
  const normalized = handle.replace(/^@/, "").trim();
  if (!normalized) return null;

  try {
    const response = await fetchYouTube(`https://www.youtube.com/@${encodeURIComponent(normalized)}`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      cache: "no-store",
    });
    if (!response.ok) return null;

    const html = await response.text();
    const patterns = [
      /"channelId":"(UC[a-zA-Z0-9_-]{20,})"/,
      /"externalId":"(UC[a-zA-Z0-9_-]{20,})"/,
      /channel_id=(UC[a-zA-Z0-9_-]{20,})/,
    ];
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match?.[1]) return match[1];
    }
  } catch {
    return null;
  }

  return null;
}

async function resolveSermonChannelId(): Promise<string> {
  const configured = liveVideoConfig.youtubeChannelId.trim();
  if (configured) return configured;

  const scraped = await resolveChannelIdFromHandle(SHANAH_YOUTUBE_HANDLE);
  if (scraped) return scraped;

  return DEFAULT_CHANNEL_ID;
}

function toSermonVideo(id: string, title: string, publishedAt: string): SermonVideo {
  return {
    id,
    title,
    publishedAt,
    watchUrl: getYouTubeVideoWatchUrl(id),
    thumbnailUrl: getYouTubeThumbnail(id),
  };
}

async function filterLongFormVideos(videos: SermonVideo[], apiKey: string): Promise<SermonVideo[]> {
  if (videos.length === 0) return videos;

  const ids = videos.map((video) => video.id).join(",");
  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.searchParams.set("part", "contentDetails");
  url.searchParams.set("id", ids);
  url.searchParams.set("key", apiKey);

  const response = await fetchYouTube(url.toString(), { cache: "no-store" });
  if (!response.ok) return videos;

  const data = (await response.json()) as {
    items?: Array<{ id?: string; contentDetails?: { duration?: string } }>;
  };
  const durationById = new Map<string, number>();
  for (const item of data.items ?? []) {
    const id = item.id?.trim();
    const duration = item.contentDetails?.duration;
    if (!id || !duration) continue;
    const seconds = parseIso8601DurationSeconds(duration);
    if (seconds != null) durationById.set(id, seconds);
  }

  return videos.filter((video) => {
    const seconds = durationById.get(video.id);
    if (seconds == null) return true;
    return seconds >= MIN_SERMON_SECONDS;
  });
}

async function fetchSermonsViaUploadsPlaylist(
  channelId: string,
  apiKey: string,
  limit: number,
): Promise<SermonVideo[]> {
  const channelUrl = new URL("https://www.googleapis.com/youtube/v3/channels");
  channelUrl.searchParams.set("part", "contentDetails");
  channelUrl.searchParams.set("id", channelId);
  channelUrl.searchParams.set("key", apiKey);

  const channelResponse = await fetchYouTube(channelUrl.toString(), { cache: "no-store" });
  if (!channelResponse.ok) return [];

  const channelData = (await channelResponse.json()) as {
    items?: Array<{ contentDetails?: { relatedPlaylists?: { uploads?: string } } }>;
  };
  const uploadsPlaylistId = channelData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads?.trim();
  if (!uploadsPlaylistId) return [];

  const playlistUrl = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
  playlistUrl.searchParams.set("part", "snippet,contentDetails");
  playlistUrl.searchParams.set("playlistId", uploadsPlaylistId);
  playlistUrl.searchParams.set("maxResults", String(Math.min(limit, 50)));
  playlistUrl.searchParams.set("key", apiKey);

  const playlistResponse = await fetchYouTube(playlistUrl.toString(), { cache: "no-store" });
  if (!playlistResponse.ok) return [];

  const playlistData = (await playlistResponse.json()) as {
    items?: Array<{
      contentDetails?: { videoId?: string; videoPublishedAt?: string };
      snippet?: { title?: string; publishedAt?: string };
    }>;
  };

  const videos: SermonVideo[] = [];
  for (const item of playlistData.items ?? []) {
    const id = item.contentDetails?.videoId?.trim();
    const title = item.snippet?.title?.trim();
    const publishedAt =
      item.contentDetails?.videoPublishedAt?.trim() ?? item.snippet?.publishedAt?.trim();
    if (!id || !title || !publishedAt) continue;
    videos.push(toSermonVideo(id, title, publishedAt));
  }

  return filterLongFormVideos(videos, apiKey);
}

async function fetchSermonsViaSearchApi(
  channelId: string,
  apiKey: string,
  limit: number,
): Promise<SermonVideo[]> {
  const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
  searchUrl.searchParams.set("part", "snippet");
  searchUrl.searchParams.set("channelId", channelId);
  searchUrl.searchParams.set("type", "video");
  searchUrl.searchParams.set("order", "date");
  searchUrl.searchParams.set("maxResults", String(Math.min(limit, 50)));
  searchUrl.searchParams.set("key", apiKey);

  const searchResponse = await fetchYouTube(searchUrl.toString(), { cache: "no-store" });
  if (!searchResponse.ok) return [];

  const searchData = (await searchResponse.json()) as {
    items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string; publishedAt?: string } }>;
  };

  const videos: SermonVideo[] = [];
  for (const item of searchData.items ?? []) {
    const id = item.id?.videoId?.trim();
    const title = item.snippet?.title?.trim();
    const publishedAt = item.snippet?.publishedAt?.trim();
    if (!id || !title || !publishedAt) continue;
    videos.push(toSermonVideo(id, title, publishedAt));
  }

  return filterLongFormVideos(videos, apiKey);
}

/**
 * YouTube's uploads playlist can lag behind a finished livestream archive.
 * Discover finished public live recordings separately, then verify their status,
 * actual end time and duration through videos.list. Never label an active stream
 * as a completed sermon or assign an invented publication timestamp.
 *
 * search.list costs 100 YouTube API quota units, so cache this lookup across
 * requests. Ordinary uploaded videos still refresh independently.
 */
async function fetchCompletedLivestreamSermons(
  channelId: string,
  apiKey: string,
): Promise<SermonVideo[]> {
  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("channelId", channelId);
  url.searchParams.set("type", "video");
  url.searchParams.set("eventType", "completed");
  url.searchParams.set("order", "date");
  url.searchParams.set("maxResults", "12");
  url.searchParams.set("key", apiKey);

  try {
    // Completed livestreams can take time to appear in search results.
    // The owner-provided archive is only a discovery seed: videos.list still
    // must confirm channel ownership, public status, actual end, and duration.
    let searchedIds: string[] = [];
    try {
      const searchResponse = await fetchYouTube(url.toString(), { cache: "no-store" });
      if (searchResponse.ok) {
        const searchData = (await searchResponse.json()) as {
          items?: Array<{ id?: { videoId?: string } }>;
        };
        searchedIds = (searchData.items ?? []).map((item) => item.id?.videoId).filter(
          (id): id is string => Boolean(id),
        );
      }
    } catch {
      // Search can fail independently; still verify the owner's archive by ID.
    }
    const ids = [...new Set([...KNOWN_LIVE_ARCHIVE_IDS, ...searchedIds])];
    if (ids.length === 0) return [];

    const detailsUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
    detailsUrl.searchParams.set("part", "snippet,contentDetails,liveStreamingDetails,status");
    detailsUrl.searchParams.set("id", ids.join(","));
    detailsUrl.searchParams.set("key", apiKey);
    const detailsResponse = await fetchYouTube(detailsUrl.toString(), { cache: "no-store" });
    if (!detailsResponse.ok) return [];
    const details = (await detailsResponse.json()) as {
      items?: Array<{
        id?: string;
        snippet?: { channelId?: string; title?: string };
        contentDetails?: { duration?: string };
        liveStreamingDetails?: { actualEndTime?: string };
        status?: { privacyStatus?: string };
      }>;
    };

    return (details.items ?? []).flatMap((item) => {
      const id = item.id?.trim();
      const title = item.snippet?.title?.trim();
      const endedAt = item.liveStreamingDetails?.actualEndTime;
      const duration = item.contentDetails?.duration;
      const seconds = duration ? parseIso8601DurationSeconds(duration) : null;
      if (
        !id || !title || !endedAt || !Number.isFinite(Date.parse(endedAt)) ||
        item.snippet?.channelId !== channelId ||
        item.status?.privacyStatus !== "public" ||
        seconds == null || seconds < MIN_SERMON_SECONDS
      ) return [];
      return [toSermonVideo(id, title, endedAt)];
    });
  } catch {
    return [];
  }
}

// Keep the expensive YouTube search quota bounded across server requests.
const cachedCompletedLivestreamSermons = unstable_cache(
  fetchCompletedLivestreamSermons,
  ["shanah-completed-live-sermons-v1"],
  { revalidate: 1800 },
);

const YOUTUBE_BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
} as const;

function extractVideoIdsFromYouTubeHtml(html: string, max: number): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];

  for (const match of html.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)) {
    const id = match[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    if (ids.length >= max * 3) break;
  }

  return ids;
}

async function fetchSermonsViaChannelScrape(
  handle: string,
  channelId: string,
  limit: number,
): Promise<SermonVideo[]> {
  const normalized = handle.replace(/^@/, "").trim();
  const pageUrls = [
    normalized ? `https://www.youtube.com/@${encodeURIComponent(normalized)}/videos` : null,
    channelId ? `https://www.youtube.com/channel/${encodeURIComponent(channelId)}/videos` : null,
  ].filter((url): url is string => Boolean(url));

  for (const pageUrl of pageUrls) {
    try {
      const response = await fetchYouTube(pageUrl, {
        headers: {
          ...YOUTUBE_BROWSER_HEADERS,
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        },
        cache: "no-store",
      });
      if (!response.ok) continue;

      const html = await response.text();
      const candidateIds = extractVideoIdsFromYouTubeHtml(html, limit);
      if (candidateIds.length === 0) continue;

      const videos: SermonVideo[] = [];
      for (const id of candidateIds) {
        const oEmbed = await fetchYouTubeOEmbed(id);
        const title = oEmbed?.title?.trim() || "Latest message";
        if (/^#?\s*shorts?\b/i.test(title)) continue;

        videos.push(toSermonVideo(id, title, ""));
        if (videos.length >= limit) return videos;
      }

      if (videos.length > 0) return videos;
    } catch {
      continue;
    }
  }

  return [];
}

async function fetchSermonsViaRss(channelId: string, limit: number): Promise<SermonVideo[]> {
  const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;

  const response = await fetchYouTube(feedUrl, {
    headers: {
      ...YOUTUBE_BROWSER_HEADERS,
      Accept: "application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
    },
    cache: "no-store",
  });

  if (!response.ok) return [];

  const xml = await response.text();
  return parseYouTubeChannelFeed(xml).slice(0, limit);
}

function finalizeSermonList(videos: SermonVideo[], limit: number): SermonVideo[] {
  return normalizeChannelSermonList(videos).slice(0, limit);
}

async function trySermonSource(load: () => Promise<SermonVideo[]>, source: string) {
  try {
    return await load();
  } catch (error) {
    console.warn(`[sermons] ${source} unavailable`, error instanceof Error ? error.name : "unknown error");
    return [];
  }
}

export async function loadChannelSermons(limit = 50): Promise<SermonVideo[]> {
  const channelId = await resolveSermonChannelId().catch(() => DEFAULT_CHANNEL_ID);
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();

  if (apiKey) {
    const [fromUploads, fromCompletedLives] = await Promise.all([
      trySermonSource(() => fetchSermonsViaUploadsPlaylist(channelId, apiKey, limit), "uploads"),
      trySermonSource(() => cachedCompletedLivestreamSermons(channelId, apiKey), "completed live streams"),
    ]);
    // Prefer metadata from the completed-live lookup on duplicate IDs: actual
    // end time reflects when that service finished, not when it was scheduled.
    const byId = new Map<string, SermonVideo>();
    for (const video of fromUploads) byId.set(video.id, video);
    for (const video of fromCompletedLives) byId.set(video.id, video);
    if (byId.size > 0) return finalizeSermonList([...byId.values()], limit);

    const fromSearch = await trySermonSource(() => fetchSermonsViaSearchApi(channelId, apiKey, limit), "search");
    if (fromSearch.length > 0) return finalizeSermonList(fromSearch, limit);
  }

  const fromRss = await trySermonSource(() => fetchSermonsViaRss(channelId, limit), "RSS");
  if (fromRss.length > 0) return finalizeSermonList(fromRss, limit);

  if (channelId !== DEFAULT_CHANNEL_ID) {
    const fallbackRss = await trySermonSource(() => fetchSermonsViaRss(DEFAULT_CHANNEL_ID, limit), "fallback RSS");
    if (fallbackRss.length > 0) return finalizeSermonList(fallbackRss, limit);
  }

  const fromScrape = await trySermonSource(() => fetchSermonsViaChannelScrape(SHANAH_YOUTUBE_HANDLE, channelId, limit), "channel page");
  if (fromScrape.length > 0) return finalizeSermonList(fromScrape, limit);

  return [];
}

export async function getChannelSermons(limit = 50) {
  return loadChannelSermons(limit);
}
