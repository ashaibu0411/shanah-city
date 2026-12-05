"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authorInitial } from "@/lib/community-ui-utils";

type CommunityAvatarProps = {
  name: string;
  authorId?: string;
  size?: "sm" | "md" | "lg" | "story";
  href?: string;
  ring?: boolean;
  className?: string;
};

const sizeClasses = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-12 w-12 text-base",
  story: "h-[4.5rem] w-[4.5rem] text-base",
};

const avatarCache = new Map<string, string>();

type AvatarPhoto = {
  authorId?: string;
  url: string | null;
  broken: boolean;
};

export function CommunityAvatar({
  name,
  authorId,
  size = "md",
  href,
  ring = false,
  className = "",
}: CommunityAvatarProps) {
  const [photo, setPhoto] = useState<AvatarPhoto>({ authorId, url: null, broken: false });
  if (photo.authorId !== authorId) {
    setPhoto({
      authorId,
      url: authorId ? avatarCache.get(authorId) ?? null : null,
      broken: false,
    });
  }

  useEffect(() => {
    if (!authorId) return;
    if (avatarCache.has(authorId)) return;
    const controller = new AbortController();
    let cancelled = false;
    void fetch(`/api/profile/avatar?userId=${encodeURIComponent(authorId)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const type = response.headers.get("content-type") ?? "";
        if (!response.ok || !type.startsWith("image/")) throw new Error("No profile photo.");
        return response.blob();
      })
      .then((blob) => {
        if (cancelled || !blob.type.startsWith("image/") || blob.size < 32) return;
        const objectUrl = URL.createObjectURL(blob);
        avatarCache.set(authorId, objectUrl);
        setPhoto({ authorId, url: objectUrl, broken: false });
      })
      .catch(() => {
        if (!cancelled) setPhoto({ authorId, url: null, broken: false });
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [authorId]);

  const photoUrl = photo.authorId === authorId && !photo.broken ? photo.url : null;

  const inner = (
    <div
      className={`community-avatar flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-sand-200 font-bold text-night-900 ${
        sizeClasses[size]
      } ${className}`}
    >
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoUrl}
          alt=""
          className="h-full w-full object-cover"
          onError={() => {
            if (authorId) avatarCache.delete(authorId);
            setPhoto({ authorId, url: null, broken: true });
          }}
        />
      ) : (
        <span aria-hidden>{authorInitial(name)}</span>
      )}
    </div>
  );

  const wrapped = ring ? (
    <div className="rounded-full bg-gradient-to-tr from-clay-400 via-clay-500 to-gold-400 p-[2.5px]">
      <div className="rounded-full bg-white p-[2px]">{inner}</div>
    </div>
  ) : (
    inner
  );

  if (href) {
    return (
      <Link href={href} className="shrink-0" aria-label={`${name} profile`}>
        {wrapped}
      </Link>
    );
  }

  return wrapped;
}
