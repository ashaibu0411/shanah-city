"use client";

import { useEffect, useState } from "react";

const posterCache = new Map<string, string>();

/** Reads one metadata frame. It does not download the whole video file. */
export function CommunityVideoPoster({ url, label }: { url: string; label: string }) {
  const [poster, setPoster] = useState<string | null>(() => posterCache.get(url) ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (posterCache.has(url)) {
      setPoster(posterCache.get(url) ?? null);
      return;
    }
    const video = document.createElement("video");
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.setAttribute("aria-hidden", "true");
    video.style.cssText = "position:fixed;left:-9999px;width:8px;height:8px;opacity:0;pointer-events:none";
    document.body.appendChild(video);
    let cancelled = false;

    const finish = (value: string | null) => {
      if (cancelled) return;
      if (value) {
        posterCache.set(url, value);
        setPoster(value);
      } else {
        setFailed(true);
      }
    };

    const capture = () => {
      if (video.videoWidth < 2 || video.videoHeight < 2) {
        finish(null);
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(video.videoWidth, 480);
      canvas.height = Math.round(canvas.width * (video.videoHeight / video.videoWidth));
      const context = canvas.getContext("2d");
      if (!context) {
        finish(null);
        return;
      }
      try {
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL("image/jpeg", 0.72));
      } catch {
        finish(null);
      }
    };

    video.addEventListener("loadeddata", () => {
      if (video.readyState >= 2 && video.videoWidth > 2) capture();
    });
    video.addEventListener("seeked", capture);
    video.addEventListener("error", () => finish(null), { once: true });
    video.addEventListener("loadedmetadata", () => {
      const target = Number.isFinite(video.duration) && video.duration > 0.2 ? 0.1 : 0;
      if (video.currentTime !== target) video.currentTime = target;
      else capture();
    }, { once: true });
    video.src = url;
    const timeout = window.setTimeout(() => finish(null), 8000);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      video.removeAttribute("src");
      video.load();
      video.remove();
    };
  }, [url]);

  if (poster) {
    return <img src={poster} alt="" className="community-v8-poster" />;
  }

  return (
    <span className="community-v8-poster-fallback" role="img" aria-label={failed ? label : "Loading highlight"}>
      <span className="community-v8-poster-mark" aria-hidden />
    </span>
  );
}