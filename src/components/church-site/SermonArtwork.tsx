"use client";

import { useState } from "react";

export function SermonArtwork({ thumbnail }: { thumbnail?: string }) {
  const [unavailable, setUnavailable] = useState(false);
  return (
    // The YouTube feed supplies external thumbnail hosts.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={thumbnail && !unavailable ? thumbnail : "/home/home-gallery-30.jpg"}
      alt=""
      loading="lazy"
      decoding="async"
      className="aspect-video w-full object-cover"
      onError={() => setUnavailable(true)}
    />
  );
}
