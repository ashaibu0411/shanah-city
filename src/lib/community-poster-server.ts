import { promises as fs } from "fs";
import path from "path";
import { fetchCommunityMediaBlob } from "@/lib/community-media-stream-server";

const POSTER_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,180}$/;

function privateImageHeaders(contentType: string) {
  return {
    "Content-Type": contentType,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
  };
}

function imageTypeForName(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  return "image/jpeg";
}

function posterFileDir() {
  const root = process.env.COMMUNITY_JSON_DIR?.trim() || path.join(process.cwd(), "data");
  return path.join(path.resolve(root), "community-posters");
}

function safePosterPathname(pathname: string) {
  const clean = pathname.trim().replace(/^\/+/, "");
  if (clean.includes("..") || clean.includes("\\")) return null;
  if (
    clean.startsWith("community/posters/") ||
    clean.startsWith("community/images/") ||
    clean.startsWith("community/videos/")
  ) {
    return clean;
  }
  return null;
}

function pathnameFromStoredPoster(posterUrl: string) {
  try {
    const parsed = new URL(posterUrl, "https://local.invalid");
    if (parsed.pathname.includes("/api/community/media/stream")) {
      return safePosterPathname(parsed.searchParams.get("pathname") ?? "");
    }
    if (parsed.protocol === "https:" && parsed.hostname.endsWith(".blob.vercel-storage.com")) {
      return safePosterPathname(decodeURIComponent(parsed.pathname));
    }
  } catch {
    return null;
  }
  return null;
}

async function readPosterFile(name: string) {
  if (!POSTER_NAME.test(name)) return null;
  const root = posterFileDir();
  const absolute = path.resolve(root, name);
  if (!absolute.startsWith(root + path.sep)) return null;
  try {
    const bytes = await fs.readFile(absolute);
    return new Response(bytes, { status: 200, headers: privateImageHeaders(imageTypeForName(name)) });
  } catch {
    return null;
  }
}

async function readPublicCommunityUpload(posterUrl: string) {
  const relative = posterUrl.replace(/^\/+/, "");
  if (!relative.startsWith("uploads/community/") || relative.includes("..")) return null;
  const root = path.resolve(process.cwd(), "public", "uploads", "community");
  const absolute = path.resolve(process.cwd(), "public", relative);
  if (!absolute.startsWith(root + path.sep)) return null;
  try {
    const bytes = await fs.readFile(absolute);
    return new Response(bytes, { status: 200, headers: privateImageHeaders(imageTypeForName(absolute)) });
  } catch {
    return null;
  }
}

/** Reads poster bytes on the server. Never returns the storage URL. */
export async function openCommunityPoster(posterUrl: string): Promise<Response | null> {
  const stored = posterUrl.trim();
  if (stored.startsWith("poster-file:")) {
    return readPosterFile(stored.slice("poster-file:".length));
  }
  if (stored.startsWith("/uploads/community/")) {
    return readPublicCommunityUpload(stored);
  }
  const pathname = pathnameFromStoredPoster(stored);
  if (!pathname) return null;
  try {
    const streamed = await fetchCommunityMediaBlob(pathname);
    const headers = new Headers(streamed.headers);
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.delete("Location");
    return new Response(streamed.body, { status: 200, headers });
  } catch {
    return null;
  }
}
