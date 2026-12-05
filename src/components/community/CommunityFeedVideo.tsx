"use client";

import { useEffect, useId, useRef, useState } from "react";
import { claimCommunityFeedVideo, subscribeCommunityFeedVideo } from "@/lib/community-feed-video";

export function CommunityFeedVideo({
  src,
  poster,
  onMetadata,
}: {
  src: string;
  poster?: string;
  onMetadata?: (ratio: number) => void;
}) {
  const id = useId();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    return subscribeCommunityFeedVideo((activeId) => {
      if (activeId === id) return;
      videoRef.current?.pause();
      setPlaying(false);
    });
  }, [id]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) {
          video.pause();
          setPlaying(false);
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const pause = () => {
      videoRef.current?.pause();
      setPlaying(false);
    };
    const onHide = () => {
      if (document.hidden) pause();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", pause);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", pause);
    };
  }, []);

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      if (ended) {
        video.currentTime = 0;
        setEnded(false);
      }
      claimCommunityFeedVideo(id);
      void video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      video.pause();
      setPlaying(false);
    }
  }

  return (
    <div className="community-v8-player">
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        muted={muted}
        preload="metadata"
        onLoadedMetadata={(event) => {
          const video = event.currentTarget;
          if (video.videoWidth > 0 && video.videoHeight > 0) {
            onMetadata?.(video.videoWidth / video.videoHeight);
          }
        }}
        onTimeUpdate={(event) => {
          const video = event.currentTarget;
          if (video.duration > 0) setProgress(video.currentTime / video.duration);
        }}
        onEnded={() => {
          setPlaying(false);
          setEnded(true);
        }}
        className="h-full w-full object-contain"
      />
      {!playing ? (
        <button type="button" className="community-v8-player-play" onClick={togglePlay} aria-label={ended ? "Replay video" : "Play video"}>
          <span aria-hidden />
        </button>
      ) : null}
      <div className="community-v8-player-controls">
        <button type="button" onClick={togglePlay} aria-label={playing ? "Pause video" : "Play video"}>
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          onClick={() => setMuted((value) => !value)}
          aria-label={muted ? "Unmute video" : "Mute video"}
          aria-pressed={!muted}
        >
          {muted ? "Muted" : "Sound on"}
        </button>
        <label className="community-v8-player-progress">
          <span className="sr-only">Video progress</span>
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            onChange={(event) => {
              const video = videoRef.current;
              if (!video || !video.duration) return;
              video.currentTime = (Number(event.target.value) / 1000) * video.duration;
            }}
          />
        </label>
        <button
          type="button"
          aria-label="Fullscreen video"
          onClick={() => {
            const video = videoRef.current;
            if (!video) return;
            const fullscreenVideo = video as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
            if (document.fullscreenElement) void document.exitFullscreen();
            else if (fullscreenVideo.webkitEnterFullscreen) fullscreenVideo.webkitEnterFullscreen();
            else void video.requestFullscreen?.();
          }}
        >
          Full
        </button>
      </div>
    </div>
  );
}
