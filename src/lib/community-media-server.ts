import { put } from "@vercel/blob";
import { promises as fs } from "fs";
import path from "path";
import {
  communityBlobAccessMode,
  communityBlobRequestOptions,
  isPrivateStorePublicAccessError,
  normalizeCommunityUploadedMediaUrl,
} from "@/lib/community-blob";
import {
  COMMUNITY_AUDIO_MAX_BYTES,
  COMMUNITY_IMAGE_MAX_BYTES,
  COMMUNITY_STATUS_HOURS,
  COMMUNITY_VIDEO_MAX_BYTES,
  inferCommunityAudioContentType,
  inferCommunityImageContentType,
  inferCommunityVideoContentType,
  isCommunityAudioFile,
  isCommunityImageFile,
  isCommunityVideoFile,
} from "@/lib/community-media-shared";
import { useBlobStorage } from "@/lib/use-blob";

export {
  COMMUNITY_AUDIO_MAX_BYTES,
  COMMUNITY_IMAGE_MAX_BYTES,
  COMMUNITY_VIDEO_MAX_BYTES,
  COMMUNITY_STATUS_HOURS,
} from "@/lib/community-media-shared";

function safeFileName(name: string) {
  const base = (name || "upload")
    .normalize("NFKD")
    .replace(/[\u202f\u00a0]/g, "-")
    .trim();
  return base
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "upload";
}

async function savePublicFile(
  file: File,
  folder: "images" | "videos" | "audio",
  fallbackType: string,
) {
  const contentType =
    folder === "videos"
      ? inferCommunityVideoContentType(file.name, file.type)
      : folder === "audio"
        ? inferCommunityAudioContentType(file.name, file.type)
        : inferCommunityImageContentType(file.name, file.type);

  if (useBlobStorage()) {
    const bytes = await file.arrayBuffer();
    const pathname = `community/${folder}/${Date.now()}-${safeFileName(file.name)}`;
    const opts = communityBlobRequestOptions();
    if (!opts) {
      throw new Error("Community media storage is not configured.");
    }
    const putBase = {
      contentType: file.type || contentType || fallbackType,
      token: opts.token,
      addRandomSuffix: false,
      ...(opts.storeId ? { storeId: opts.storeId } : {}),
    };

    const preferredAccess = communityBlobAccessMode();
    try {
      const blob = await put(pathname, Buffer.from(bytes), {
        ...putBase,
        access: preferredAccess,
      });
      return normalizeCommunityUploadedMediaUrl(pathname, blob.url, preferredAccess);
    } catch (error) {
      if (preferredAccess === "public" && isPrivateStorePublicAccessError(error)) {
        const blob = await put(pathname, Buffer.from(bytes), {
          ...putBase,
          access: "private",
        });
        return normalizeCommunityUploadedMediaUrl(pathname, blob.url, "private");
      }
      throw error;
    }
  }

  const uploadsDir = path.join(process.cwd(), "public", "uploads", "community", folder);
  await fs.mkdir(uploadsDir, { recursive: true });
  const fileName = `${Date.now()}-${safeFileName(file.name)}`;
  await fs.writeFile(path.join(uploadsDir, fileName), Buffer.from(await file.arrayBuffer()));
  return `/uploads/community/${folder}/${fileName}`;
}

export async function saveCommunityPoster(file: File) {
  if (!isCommunityImageFile(file)) {
    throw new Error("Poster must be an image.");
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error("Poster must be under 2 MB.");
  }
  const posterName = `${Date.now()}-${safeFileName(file.name || "poster.jpg")}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  if (useBlobStorage()) {
    try {
      const opts = communityBlobRequestOptions();
      if (!opts) throw new Error("Community media storage is not configured.");
      const pathname = `community/posters/${posterName}`;
      const blob = await put(pathname, bytes, {
        access: "private",
        contentType: inferCommunityImageContentType(file.name, file.type),
        token: opts.token,
        addRandomSuffix: false,
        ...(opts.storeId ? { storeId: opts.storeId } : {}),
      });
      return normalizeCommunityUploadedMediaUrl(pathname, blob.url, "private");
    } catch {
      // A failed private upload must not fall back to a public blob URL.
    }
  }
  const dir = path.join(
    process.env.COMMUNITY_JSON_DIR?.trim() || path.join(process.cwd(), "data"),
    "community-posters",
  );
  await fs.mkdir(dir, { recursive: true });
  const storedName = posterName.replace(/[^a-z0-9._-]/gi, "").slice(0, 160) || "poster.jpg";
  await fs.writeFile(path.join(dir, storedName), bytes);
  return `poster-file:${storedName}`;
}

export async function saveCommunityImage(file: File) {
  if (!isCommunityImageFile(file)) {
    throw new Error("Upload a JPG, PNG, WEBP, or GIF image.");
  }
  if (file.size > COMMUNITY_IMAGE_MAX_BYTES) {
    throw new Error("Image must be under 12 MB.");
  }
  return savePublicFile(file, "images", "image/jpeg");
}

export async function saveCommunityVideo(file: File) {
  if (!isCommunityVideoFile(file)) {
    throw new Error("Upload an MP4, MOV, or WEBM video.");
  }
  if (file.size > COMMUNITY_VIDEO_MAX_BYTES) {
    throw new Error("Video must be under 100 MB.");
  }
  return savePublicFile(file, "videos", "video/mp4");
}

export async function saveCommunityAudio(file: File) {
  if (!isCommunityAudioFile(file)) {
    throw new Error("Upload an MP3, M4A, WAV, WebM, or OGG audio file.");
  }
  if (file.size > COMMUNITY_AUDIO_MAX_BYTES) {
    throw new Error("Audio must be under 15 MB.");
  }
  return savePublicFile(file, "audio", "audio/mpeg");
}

export async function saveCommunityMedia(file: File) {
  if (isCommunityImageFile(file)) {
    return { mediaUrl: await saveCommunityImage(file), mediaType: "image" as const };
  }
  if (isCommunityAudioFile(file)) {
    return { mediaUrl: await saveCommunityAudio(file), mediaType: "audio" as const };
  }
  if (isCommunityVideoFile(file)) {
    return { mediaUrl: await saveCommunityVideo(file), mediaType: "video" as const };
  }
  throw new Error("Upload a photo, video, or audio file.");
}

export function communityStatusExpiry() {
  return new Date(Date.now() + COMMUNITY_STATUS_HOURS * 60 * 60 * 1000);
}
