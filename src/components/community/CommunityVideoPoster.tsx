"use client";

import { useState } from "react";

/** Uses a stored poster. Missing or failed posters use a branded tile, never a blank video frame. */
export function CommunityVideoPoster({
  posterUrl,
  label,
}: {
  posterUrl?: string | null;
  label: string;
}) {
  const [failed, setFailed] = useState(false);

  if (posterUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={posterUrl}
        alt=""
        className="community-v8-poster"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <span className="community-v8-poster-fallback" role="img" aria-label={label}>
      <span className="community-v8-poster-mark" aria-hidden />
    </span>
  );
}
