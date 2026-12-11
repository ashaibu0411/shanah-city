"use client";

import { useEffect, useState } from "react";
import { BIRTHDAY_HEADING, celebrationInitials } from "@/lib/birthday-center";

const portraitCache = new Map<string, string>();

export function BirthdayCelebrationCard({
  name,
  message,
  invitation,
  memberId,
  photoUrl,
}: {
  name: string;
  message: string;
  invitation: string;
  memberId?: string | null;
  photoUrl?: string | null;
}) {
  const initials = celebrationInitials(name);
  const [liveUrl, setLiveUrl] = useState<string | null>(memberId ? portraitCache.get(memberId) ?? null : null);
  const [liveFailed, setLiveFailed] = useState(false);

  useEffect(() => {
    if (!memberId || portraitCache.has(memberId)) return;
    const controller = new AbortController();
    let cancelled = false;
    void fetch(`/api/profile/avatar?userId=${encodeURIComponent(memberId)}`, { signal: controller.signal })
      .then(async (response) => {
        const type = response.headers.get("content-type") ?? "";
        if (!response.ok || !type.startsWith("image/")) throw new Error("No profile photo.");
        return response.blob();
      })
      .then((blob) => {
        if (cancelled || !blob.type.startsWith("image/") || blob.size < 32) return;
        const objectUrl = URL.createObjectURL(blob);
        portraitCache.set(memberId, objectUrl);
        setLiveUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setLiveFailed(true);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [memberId]);

  const stored = photoUrl && !photoUrl.startsWith("avatar:") && !photoUrl.startsWith("blob:") ? photoUrl : null;
  const src = liveUrl || (liveFailed || !memberId ? stored : null);

  return (
    <section
      className="overflow-hidden rounded-2xl border border-[#c9a66b]/60 bg-[#f7f4ee] text-[#1a2240] dark:border-[#c9a66b]/40 dark:bg-[#10264a] dark:text-[#f8f7f4]"
      aria-label={`Birthday celebration for ${name}`}
    >
      <div className="border-b border-[#c9a66b]/50 px-4 py-3 text-center">
        <p className="font-display text-[0.72rem] font-semibold tracking-[0.16em] text-[#7a6233] dark:text-[#c9a66b]">
          {BIRTHDAY_HEADING}
        </p>
      </div>
      <div className="flex flex-col items-center px-5 py-6 text-center">
        {src ? (
          <img
            src={src}
            alt=""
            className="h-32 w-32 rounded-full object-cover ring-4 ring-[#c9a66b]"
            onError={() => {
              if (memberId) portraitCache.delete(memberId);
              setLiveFailed(true);
            }}
          />
        ) : (
          <div
            className="flex h-32 w-32 items-center justify-center rounded-full bg-[#e7c98a] font-display text-3xl font-semibold text-[#10264a] ring-4 ring-[#c9a66b]"
            aria-hidden
          >
            {initials}
          </div>
        )}
        <h3 className="mt-4 font-display text-[1.85rem] font-semibold leading-tight">{name}</h3>
        <p className="mt-3 max-w-md text-sm leading-relaxed">{message}</p>
        <p className="mt-4 max-w-md text-sm font-medium text-[#6d5730] dark:text-[#c9a66b]">{invitation}</p>
      </div>
    </section>
  );
}
