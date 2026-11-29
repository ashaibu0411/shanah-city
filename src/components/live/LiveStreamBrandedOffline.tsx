"use client";

import Image from "next/image";
import { brandLogos, liveStream } from "@/lib/site";
import type { StreamPreview } from "@/lib/types";
import { ExternalLink } from "@/components/ui";

type LiveStreamBrandedOfflineProps = {
  preview: StreamPreview;
  compact?: boolean;
};

export function LiveStreamBrandedOffline({ preview, compact }: LiveStreamBrandedOfflineProps) {
  return (
    <div
      className={`relative flex w-full flex-col items-center justify-center overflow-hidden bg-night-900 text-center ${
        compact ? "min-h-[17rem] px-4 py-5" : "min-h-[18rem] px-6 py-8"
      }`}
    >
      <div className="relative z-[1] flex max-w-sm flex-col items-center">
        <Image
          src={brandLogos.default}
          alt="Shanah City"
          width={120}
          height={40}
          className="h-7 w-auto drop-shadow-md"
        />
        <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.24em] text-gold-300">
          Live worship
        </p>
        <p className={`mt-1 font-display font-semibold text-sand-50 ${compact ? "text-lg" : "text-xl"}`}>
          We&apos;re between broadcasts
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-sand-50/80">
          Join us on {preview.platform} for the next service.
        </p>
        <p className="mt-2 text-xs font-medium text-gold-300/90">{liveStream.scheduledAt}</p>
        <ExternalLink
          href={preview.url}
          className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-sand-50 px-4 text-sm font-semibold text-night-900 transition hover:bg-sand-200"
        >
          Watch on {preview.platform}
        </ExternalLink>
      </div>
    </div>
  );
}
