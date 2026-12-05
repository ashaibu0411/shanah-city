import { upload } from "@vercel/blob/client";
import {
  communityBlobAccessMode,
  isPrivateStorePublicAccessError,
  normalizeCommunityUploadedMediaUrl,
} from "@/lib/community-blob";
import {
  COMMUNITY_AUDIO_MAX_BYTES,
  COMMUNITY_IMAGE_MAX_BYTES,
  COMMUNITY_VIDEO_MAX_BYTES,
  inferCommunityAudioContentType,
  inferCommunityImageContentType,
  inferCommunityMediaType,
  inferCommunityVideoContentType,
  normalizeCommunityFileMime,
  isCommunityAudioFile,
  isCommunityImageFile,
  isCommunityVideoFile,
} from "@/lib/community-media-shared";
import { readJsonResponse } from "@/lib/read-json-response";

function uploadHandleUrl() {
  return "/api/community/media/upload";
}

function friendlyCommunityUploadError(
  message: string,
  fileSize: number,
  mediaType: "image" | "video" | "audio",
) {
  const lower = message.toLowerCase();
  if (
    lower.includes("access denied") ||
    lower.includes("valid token") ||
    lower.includes("blob_read_write_token") ||
    lower.includes("storage is not configured") ||
    lower.includes("private store")
  ) {
    return mediaType === "audio"
      ? "Voice upload isn't set up on the server yet. Please tell the church team, or try again later."
      : "Moments media upload isn't set up on the server yet. Please tell the church team to connect Vercel Blob (BLOB_READ_WRITE_TOKEN), or try again later.";
  }
  if (lower.includes("sign in")) {
    return message;
  }
  if (fileSize > COMMUNITY_MEDIA_FALLBACK_MAX_BYTES) {
    if (mediaType === "audio") {
      return "Recording is too large for backup upload. Check your connection and try again.";
    }
    return "Couldn't upload this video. Check your connection and try a shorter clip or lower quality.";
  }
  if (lower.includes("network") || lower.includes("failed to fetch")) {
    return "Connection problem while uploading. Check your network and try again.";
  }
  return message;
}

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

function uploadContentType(file: File, mediaType: "image" | "video" | "audio") {
  if (mediaType === "audio") {
    return inferCommunityAudioContentType(file.name, file.type);
  }
  if (file.type) return normalizeCommunityFileMime(file.type) || file.type;
  if (mediaType === "video") return inferCommunityVideoContentType(file.name);
  return inferCommunityImageContentType(file.name);
}

function uploadFolder(mediaType: "image" | "video" | "audio") {
  if (mediaType === "video") return "videos";
  if (mediaType === "audio") return "audio";
  return "images";
}

/** Vercel serverless POST body limit — fallback `/api/community/media` cannot accept larger files. */
const COMMUNITY_MEDIA_FALLBACK_MAX_BYTES = 4 * 1024 * 1024;

export async function uploadCommunityMediaClient(
  file: File,
  options?: { onProgress?: (percent: number) => void; purpose?: "media" | "poster" },
) {
  const mediaType = inferCommunityMediaType(file);
  if (!mediaType) {
    throw new Error("Upload a photo, video, or audio file.");
  }
  if (mediaType === "image" && file.size > COMMUNITY_IMAGE_MAX_BYTES) {
    throw new Error("Image must be under 12 MB.");
  }
  if (mediaType === "video" && file.size > COMMUNITY_VIDEO_MAX_BYTES) {
    throw new Error("Video must be under 100 MB. Try a shorter clip or lower quality.");
  }
  if (mediaType === "audio" && file.size > COMMUNITY_AUDIO_MAX_BYTES) {
    throw new Error("Audio must be under 15 MB.");
  }

  const posterUpload = options?.purpose === "poster";
  const folder = posterUpload ? "posters" : uploadFolder(mediaType);
  const pathname = `community/${folder}/${Date.now()}-${safeFileName(file.name)}`;

  const preferredAccess = posterUpload ? "private" : communityBlobAccessMode();
  const contentType = uploadContentType(file, mediaType);

  async function tryDirectUpload(access: "public" | "private") {
    const blob = await upload(pathname, file, {
      access,
      handleUploadUrl: uploadHandleUrl(),
      multipart: file.size > 8 * 1024 * 1024,
      contentType,
      onUploadProgress: options?.onProgress
        ? ({ percentage }) => options.onProgress?.(Math.round(percentage))
        : undefined,
    });
    return {
      mediaUrl: normalizeCommunityUploadedMediaUrl(pathname, blob.url, access),
      mediaType,
    };
  }

  try {
    try {
      return await tryDirectUpload(preferredAccess);
    } catch (firstError) {
      if (
        preferredAccess === "public" &&
        isPrivateStorePublicAccessError(firstError)
      ) {
        return await tryDirectUpload("private");
      }
      throw firstError;
    }
  } catch (blobError) {
    const blobMessage =
      blobError instanceof Error ? blobError.message : "Direct upload failed.";
    if (file.size > COMMUNITY_MEDIA_FALLBACK_MAX_BYTES) {
      throw new Error(friendlyCommunityUploadError(blobMessage, file.size, mediaType));
    }
    try {
      return await uploadCommunityMediaFallback(file, mediaType, posterUpload ? "poster" : undefined);
    } catch (fallbackError) {
      const fallbackMessage =
        fallbackError instanceof Error ? fallbackError.message : "Upload failed.";
      throw new Error(
        friendlyCommunityUploadError(fallbackMessage || blobMessage, file.size, mediaType),
      );
    }
  }
}

async function uploadCommunityMediaFallback(
  file: File,
  mediaType: "image" | "video" | "audio",
  purpose?: "poster",
) {
  const formData = new FormData();
  formData.append("file", file);
  if (purpose === "poster") formData.append("purpose", "poster");
  const response = await fetch("/api/community/media", { method: "POST", body: formData });
  const data = await readJsonResponse<{ mediaUrl?: string; mediaType?: string; error?: string }>(
    response,
  );
  if (!response.ok) {
    throw new Error(data.error ?? "Upload failed.");
  }
  if (!data.mediaUrl?.trim()) {
    throw new Error(
      mediaType === "audio"
        ? "Voice upload did not return a file link. Try again."
        : "Upload did not return a file link. Try again.",
    );
  }
  const savedType = data.mediaType as "image" | "video" | "audio" | undefined;
  if (!savedType) {
    throw new Error("Upload response was incomplete. Try again.");
  }
  if (savedType !== mediaType) {
    if (mediaType === "audio") {
      throw new Error("This file was saved as video or photo, not voice audio. Try recording again.");
    }
    throw new Error("This file type did not match what we expected. Try another file.");
  }
  return { mediaUrl: data.mediaUrl, mediaType: savedType };
}

export function validateCommunityStoryFile(file: File) {
  if (!isCommunityImageFile(file) && !isCommunityVideoFile(file) && !isCommunityAudioFile(file)) {
    return "Upload a photo, video, or audio file.";
  }
  if (isCommunityImageFile(file) && file.size > COMMUNITY_IMAGE_MAX_BYTES) {
    return "Image must be under 12 MB.";
  }
  if (isCommunityVideoFile(file) && file.size > COMMUNITY_VIDEO_MAX_BYTES) {
    return "Video must be under 100 MB. Try a shorter clip or lower quality.";
  }
  if (isCommunityAudioFile(file) && file.size > COMMUNITY_AUDIO_MAX_BYTES) {
    return "Audio must be under 15 MB.";
  }
  return null;
}

/** Prayer/praise posts — photos and videos only (audio → use Moments). */
export function validateCommunityPostMediaFile(file: File) {
  if (!isCommunityImageFile(file) && !isCommunityVideoFile(file)) {
    return "Upload a photo or video file. For audio, use Moments (+ on Stories).";
  }
  if (isCommunityImageFile(file) && file.size > COMMUNITY_IMAGE_MAX_BYTES) {
    return "Image must be under 12 MB.";
  }
  if (isCommunityVideoFile(file) && file.size > COMMUNITY_VIDEO_MAX_BYTES) {
    return "Video must be under 100 MB. Try a shorter clip or lower quality.";
  }
  return null;
}
