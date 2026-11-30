"use client";

import { useEffect, useState } from "react";
import { useShanahMedia, SHANAH_MEDIA_SPEEDS } from "@/components/media/ShanahMediaPlayerProvider";
import { useDevotionPlayer } from "@/components/devotions/DevotionPlayerProvider";
import { DEVOTION_AI_AUDIO_NAME, type DevotionChapter } from "@/lib/devotion-narration";
import { downloadDevotionAudio, getDevotionDownload, removeDevotionDownload, type DownloadedDevotion } from "@/lib/devotion-downloads";
import { devotionMusicSource, useDevotionMusicPreferences } from "@/lib/devotion-music-client";
import { loadMediaProgress } from "@/lib/shanah-media-progress";
import type { Devotion } from "@/lib/types";
import type { ShanahMediaSpeed } from "@/lib/shanah-media-types";

const button = "min-h-11 rounded-full border border-[var(--color-border)] px-3 text-sm font-semibold disabled:opacity-50";

function clock(seconds: number) {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function DevotionRecordingPlayer({ devotion }: { devotion: Devotion }) {
  const media = useShanahMedia();
  const speech = useDevotionPlayer();
  const music = useDevotionMusicPreferences();
  const [remembered, setRemembered] = useState(0);
  const [chapters, setChapters] = useState<DevotionChapter[]>([]);
  const [download, setDownload] = useState<DownloadedDevotion>();
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const id = `devotion-${devotion.id}`;
  const recordingUrl = devotion.audioUrl!;
  const current = media.item?.id === id;
  const managed = recordingUrl.startsWith("/api/devotions/audio/recording/");
  const resumeKey = managed ? `${id}:${recordingUrl.split("/").at(-1)}` : id;
  const cached = download?.audioUrl === recordingUrl ? download : undefined;
  const active = current && media.playing && !media.paused;

  useEffect(() => {
    let alive = true;
    setRemembered(loadMediaProgress(resumeKey));
    setChapters([]);
    void getDevotionDownload(devotion.id).then((entry) => { if (alive) setDownload(entry); }).catch(() => undefined);
    if (managed) {
      void fetch(`${recordingUrl}?details=1`).then((response) => response.ok ? response.json() : null)
        .then((data) => { if (alive && Array.isArray(data?.chapters)) setChapters(data.chapters); }).catch(() => undefined);
    }
    return () => { alive = false; };
  }, [devotion.id, managed, recordingUrl, resumeKey]);

  function play(startAt?: number) {
    const url = cached ? URL.createObjectURL(cached.bytes) : recordingUrl;
    void media.play({
      id, kind: "devotion-audio", title: devotion.title, artist: "Shanah City Devotions",
      audioUrl: url, artworkUrl: devotion.artworkSquareUrl, href: `/devotions/${encodeURIComponent(devotion.id)}?mode=listen`, resumeKey,
    }, { startAt });
  }

  async function toggleDownload() {
    setNotice("");
    setDownloadBusy(true);
    try {
      if (cached) {
        await removeDevotionDownload(devotion.id);
        setDownload(undefined);
        setNotice("Download removed from this device.");
      } else {
        await downloadDevotionAudio(devotion);
        setDownload(await getDevotionDownload(devotion.id));
        setNotice("Saved to this device.");
      }
    } catch {
      setNotice("Offline storage is unavailable or the download could not finish.");
    } finally {
      setDownloadBusy(false);
    }
  }

  const position = current ? media.position : remembered;
  const duration = current && Number.isFinite(media.duration) ? media.duration : 0;
  const section = [...chapters].reverse().find((chapter) => chapter.seconds <= position);
  return (
    <section aria-label="Devotion audio player" className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-sand-50 p-4 text-[var(--color-ink)] dark:bg-[var(--color-surface)] sm:p-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">Daily devotional audio</p>
        <h2 className="mt-1 font-display text-xl font-semibold">{devotion.title}</h2>
        {devotion.audioName === DEVOTION_AI_AUDIO_NAME && <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{DEVOTION_AI_AUDIO_NAME}</p>}
      </div>

      <div className="space-y-1">
        <input className="min-h-9 w-full accent-[#10264a] dark:accent-amber-300" type="range" aria-label="Playback position" min={0} max={duration || 1}
          value={duration ? Math.min(position, duration) : 0} step={0.25} disabled={!duration}
          onChange={(event) => media.seek(Number(event.target.value))} />
        <div className="flex justify-between text-xs tabular-nums text-[var(--color-ink-muted)]">
          <span>{clock(position)}</span><span>{duration ? clock(duration) : "—"}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} disabled={!current || !duration} onClick={() => media.skipBackward(15)} aria-label="Rewind 15 seconds">−15s</button>
        <button type="button" className="min-h-11 rounded-full bg-night-900 px-5 text-sm font-semibold text-sand-50 dark:bg-sand-100 dark:text-night-900"
          onClick={() => active ? media.pause() : current && media.paused ? media.resume() : play()}>
          {active ? "Pause" : position > 0 ? "Resume" : "Play"}
        </button>
        <button type="button" className={button} disabled={!current || !duration} onClick={() => media.skipForward(15)} aria-label="Forward 15 seconds">+15s</button>
        <label className="sr-only" htmlFor={`speed-${id}`}>Playback speed</label>
        <select id={`speed-${id}`} className={`${button} bg-[var(--color-surface)]`} value={media.playbackRate}
          onChange={(event) => media.setPlaybackRate(Number(event.target.value) as ShanahMediaSpeed)}>
          {SHANAH_MEDIA_SPEEDS.map((speed) => <option key={speed} value={speed}>{speed}×</option>)}
        </select>
      </div>
      {current && media.loading && <p role="status" className="text-sm text-[var(--color-ink-muted)]">Loading recording…</p>}
      {current && media.error && <div className="space-y-2 text-sm">
        <p role="alert">This recording could not play. Check your connection or use device narration.</p>
        <button type="button" className={button} onClick={() => { media.stop(); speech.play({ ...devotion, audioUrl: undefined, audioName: undefined }); }}>Use device narration</button>
      </div>}

      {chapters.length > 1 && <label className="flex flex-wrap items-center gap-2 text-sm">
        Read-along section
        <select aria-label="Read-along section" className={`${button} bg-[var(--color-surface)]`} value={section ? String(chapters.indexOf(section)) : ""}
          onChange={(event) => {
            const chapter = chapters[Number(event.target.value)];
            if (chapter) { if (current && duration) media.seek(chapter.seconds); else play(chapter.seconds); }
          }}>
          <option value="" disabled>Jump to a section</option>
          {chapters.map((chapter, index) => <option value={index} key={index}>{chapter.label}</option>)}
        </select>
      </label>}

      {devotionMusicSource() && <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="inline-flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={music.enabled} onChange={(event) => music.save(event.target.checked, music.volume)} />
          Background music
        </label>
        {music.enabled && <label className="flex items-center gap-2">
          Music volume
          <input aria-label="Music volume" type="range" min={0} max={100} value={music.volume} onChange={(event) => music.save(true, Number(event.target.value))} />
        </label>}
      </div>}

      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] pt-3">
        <button type="button" className={button} disabled={downloadBusy} onClick={() => void toggleDownload()}>
          {downloadBusy ? "Working…" : cached ? "Remove download" : "Download for offline"}
        </button>
        <a className="px-2 py-2 text-sm font-semibold underline underline-offset-4" href="/devotions/offline/index.html">Downloads</a>
        {notice && <p role="status" className="basis-full text-sm text-[var(--color-ink-muted)]">{notice}</p>}
      </div>
    </section>
  );
}
