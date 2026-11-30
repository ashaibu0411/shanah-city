"use client";

import { useEffect, useRef } from "react";
import { useShanahMediaOptional } from "@/components/media/ShanahMediaPlayerProvider";
import { devotionMusicSource, useDevotionMusicPreferences } from "@/lib/devotion-music-client";

export function DevotionBackgroundMusic() {
  const player = useShanahMediaOptional();
  const music = useDevotionMusicPreferences();
  const ref = useRef<HTMLAudioElement>(null);
  const source = devotionMusicSource();
  const playing = player?.item?.kind === "devotion-audio" && player.playing && !player.paused && !player.error;
  const target = playing && music.enabled ? music.volume / 100 * 0.22 : 0;

  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    if (target > 0 && audio.paused) {
      audio.volume = 0;
      void audio.play().catch(() => undefined);
    }
    const timer = window.setInterval(() => {
      const difference = target - audio.volume;
      if (Math.abs(difference) <= 0.02) {
        audio.volume = target;
        if (!target) audio.pause();
        window.clearInterval(timer);
      } else {
        audio.volume += Math.sign(difference) * 0.02;
      }
    }, 45);
    return () => window.clearInterval(timer);
  }, [source, target]);

  return source ? <audio ref={ref} src={source} loop playsInline preload="none" className="hidden" /> : null;
}
