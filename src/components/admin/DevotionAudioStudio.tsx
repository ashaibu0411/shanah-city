"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { useAudioRecorder, formatRecordingElapsed } from "@/lib/use-audio-recorder";
import { DEVOTION_RECORDING_MAX_BYTES, DEVOTION_SERVER_UPLOAD_MAX_BYTES, DEVOTION_VOICES } from "@/lib/devotion-narration";
import type { Devotion } from "@/lib/types";

const endpoint = "/api/devotions/audio/studio";
const field = "min-h-11 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)]";
const button = "min-h-11 rounded-xl border border-[var(--color-border)] px-3 text-sm font-semibold text-[var(--color-ink)] disabled:opacity-50";
const primary = "min-h-11 rounded-xl bg-night-900 px-4 text-sm font-semibold text-sand-50 disabled:opacity-50 dark:bg-sand-100 dark:text-night-900";

type Recording = { id: string; source: string; voice: string | null; fileName: string | null; status: string; url: string | null; outdated: boolean; active: boolean };
type Studio = { enabled: boolean; directUpload: boolean; uploadPrefix: string; canGenerate: boolean; characters: number; estimate: number; activeUrl: string | null; status: string; recordings: Recording[] };

async function studioResponse(response: Response) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? "Audio Studio is unavailable. Please try again.");
  return data;
}

export function DevotionAudioStudio({ devotion, onApproved }: { devotion: Devotion; onApproved: (devotion: Devotion) => void }) {
  const [data, setData] = useState<Studio | null>(null);
  const [voice, setVoice] = useState<string>(DEVOTION_VOICES[0].id);
  const [speed, setSpeed] = useState(0.95);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [sample, setSample] = useState("");
  const [capture, setCapture] = useState<{ file: File; url: string } | null>(null);
  const [selected, select] = useState<string | null>(null);
  const [outdatedApproved, acknowledgeOutdated] = useState(false);
  const mounted = useRef(true);
  const recorder = useAudioRecorder();
  const { hasCapture, buildFile } = recorder;
  const selectedRecording = data?.recordings.find((record) => record.id === selected);
  const preview = selectedRecording?.url ?? data?.activeUrl;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const next: Studio = await studioResponse(await fetch(`${endpoint}?id=${encodeURIComponent(devotion.id)}`, { cache: "no-store" }));
      if (mounted.current) setData(next);
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : "Audio Studio is unavailable.");
    }
  }, [devotion.id]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!data?.recordings.some((record) => record.status === "generating") && busy !== "Generating") return;
    const timer = window.setInterval(() => { void refresh(); }, 2500);
    return () => window.clearInterval(timer);
  }, [busy, data?.recordings, refresh]);

  useEffect(() => {
    if (!hasCapture) return;
    const file = buildFile("devotion");
    if (!file) return;
    const url = URL.createObjectURL(file);
    setCapture({ file, url });
    return () => URL.revokeObjectURL(url);
    // buildFile reads the completed recorder buffers; only a new capture changes them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasCapture]);

  async function action(label: string, payload: Record<string, unknown> | FormData) {
    setBusy(label);
    setError("");
    try {
      const multipart = payload instanceof FormData;
      if (multipart) payload.append("id", devotion.id);
      return await studioResponse(await fetch(endpoint, {
        method: "POST",
        headers: multipart ? undefined : { "Content-Type": "application/json" },
        body: multipart ? payload : JSON.stringify({ ...payload, id: devotion.id }),
      }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Try again.");
      return null;
    } finally {
      setBusy("");
      void refresh();
    }
  }

  async function generate(sampleOnly: boolean) {
    setSample("");
    const response = await action(sampleOnly ? "Preparing voice preview" : "Generating", { action: sampleOnly ? "sample" : "generate", voice, speed });
    if (!response) return;
    if (sampleOnly) setSample(response.url);
    else { select(response.id); acknowledgeOutdated(false); }
  }

  async function uploadRecording(file: File, recorded: boolean) {
    setError("");
    if (file.size > DEVOTION_RECORDING_MAX_BYTES) {
      setError("Choose an audio file under 25 MB.");
      return;
    }
    let response;
    if (file.size <= DEVOTION_SERVER_UPLOAD_MAX_BYTES) {
      const form = new FormData();
      form.append("action", "upload");
      form.append("recorded", String(recorded));
      form.append("file", file);
      response = await action("Uploading", form);
    } else {
      if (!data?.directUpload) { setError("Choose an audio file under 4 MB while direct uploads are unavailable."); return; }
      const ext = file.name.split(".").at(-1)?.toLowerCase();
      const mime = file.type.split(";")[0] || ({ mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg", webm: "audio/webm" } as Record<string, string>)[ext ?? ""];
      if (!ext || !/^[a-z\d]{2,5}$/.test(ext) || !mime) { setError("Choose an audio file with a recognized format."); return; }
      setBusy("Uploading");
      try {
        const pathname = `${data.uploadPrefix}${crypto.randomUUID()}.${ext}`;
        const object = await upload(pathname, file, { access: "private", contentType: mime, handleUploadUrl: "/api/devotions/audio/upload", multipart: true });
        response = await action("Validating audio", { action: "upload", pathname: object.pathname, fileName: file.name, recorded });
      } catch {
        setError("The direct upload could not finish. Check your connection and try again.");
      } finally {
        setBusy("");
      }
    }
    if (response) { select(response.id); acknowledgeOutdated(false); }
  }

  const nextRecording = data?.recordings.find((record) => !record.active);
  const candidate = selectedRecording ? (selectedRecording.active ? undefined : selectedRecording) : nextRecording;
  const status = busy === "Generating" || candidate?.status === "generating" ? "Generating"
    : candidate?.status === "ready" ? "Ready for review"
    : candidate?.status === "failed" ? "Failed"
    : data?.status ?? "Not generated";

  return (
    <section aria-label="Devotional Audio Studio" className="space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-[var(--color-ink)] sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-semibold">Devotional Audio Studio</h2>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">Audio releases with the saved devotion. Review it here before attaching it.</p>
        </div>
        <p role="status" className="rounded-full border border-[var(--color-border)] px-3 py-1 text-sm">{status}</p>
      </div>
      <div className="border-t border-[var(--color-border)] pt-4">
        <h3 className="font-semibold">AI narration</h3>
        <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
          {data?.enabled ? `Google Neural2 · Estimated $${data.estimate.toFixed(3)} per full recording. Voice previews also count toward the generation limit.` : "AI narration requires an approved provider configuration. Recording and upload work independently."}
        </p>
        {data && !data.canGenerate && <p className="mt-2 text-sm">This reading exceeds the provider’s input limit. Use a recording or an audio upload.</p>}
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-sm">Voice
            <select className={field} value={voice} onChange={(event) => { setVoice(event.target.value); setSample(""); }}>
              {DEVOTION_VOICES.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Pacing
            <select className={field} value={speed} onChange={(event) => { setSpeed(Number(event.target.value)); setSample(""); }}>
              <option value="0.85">Unhurried</option><option value="0.95">Gentle</option><option value="1">Natural</option><option value="1.1">Brisk</option>
            </select>
          </label>
          <button type="button" className={button} disabled={!data?.enabled || Boolean(busy)} onClick={() => void generate(true)}>Preview voice</button>
          <button type="button" className={primary} disabled={!data?.enabled || !data.canGenerate || Boolean(busy)} onClick={() => void generate(false)}>
            {data?.recordings[0]?.status === "failed" ? "Retry generation" : "Generate narration"}
          </button>
        </div>
        {sample && <audio className="mt-3 w-full" controls src={sample} aria-label="AI voice preview" />}
      </div>

      <div className="border-t border-[var(--color-border)] pt-4">
        <h3 className="font-semibold">Record or upload</h3>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className={button} disabled={Boolean(busy)} onClick={() => {
            if (recorder.recording) recorder.stop();
            else { setCapture(null); void recorder.start(); }
          }}>{recorder.recording ? `Stop recording · ${formatRecordingElapsed(recorder.elapsed)}` : "Record voice"}</button>
          <label className="text-sm">
            <span className="sr-only">Upload devotional audio</span>
            <input aria-label="Upload devotional audio" type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.webm" disabled={Boolean(busy) || recorder.recording}
              className="max-w-full file:mr-3 file:rounded-xl file:border-0 file:bg-night-900 file:px-3 file:py-2 file:text-sand-50"
              onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void uploadRecording(file, false); }} />
          </label>
        </div>
        {recorder.error && <p role="alert" className="mt-2 text-sm">{recorder.error}</p>}
        {capture && !recorder.recording && <div className="mt-3 space-y-2">
          <audio controls src={capture.url} className="w-full" aria-label="Recorded voice preview" />
          <button type="button" className={button} disabled={Boolean(busy)} onClick={() => void uploadRecording(capture.file, true)}>Save recording for review</button>
        </div>}
      </div>

      {preview || data?.recordings.length ? <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
        <h3 className="font-semibold">Review and publish</h3>
        {data?.recordings.length ? <label className="grid gap-1 text-sm">Recording
          <select className={field} value={selected ?? ""} onChange={(event) => { select(event.target.value || null); acknowledgeOutdated(false); }}>
            <option value="">Current attached audio</option>
            {data.recordings.map((record) => <option key={record.id} value={record.id}>
              {record.source === "ai" ? "AI narration" : record.fileName || "Voice recording"} · {record.active ? data.status : record.status === "ready" ? "Ready for review" : record.status}{record.outdated ? " · Text changed" : ""}
            </option>)}
          </select>
        </label> : null}
        {preview && <audio controls preload="metadata" src={preview} className="w-full" aria-label="Complete recording preview" />}
        {!selected && data?.activeUrl && <button type="button" className={button} disabled={Boolean(busy)} onClick={async () => {
          if (!window.confirm("Detach this recording from the devotion?")) return;
          const response = await action("Detaching audio", { action: "detach" });
          if (response?.devotion) onApproved(response.devotion);
        }}>Detach audio</button>}
        {selectedRecording?.outdated && <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={outdatedApproved} onChange={(event) => acknowledgeOutdated(event.target.checked)} />
          I reviewed this recording against the edited devotion.
        </label>}
        {selectedRecording?.url && (!selectedRecording.active || selectedRecording.outdated) && <button type="button" className={primary}
          disabled={Boolean(busy) || (selectedRecording.outdated && !outdatedApproved)}
          onClick={async () => {
            const response = await action("Attaching audio", { action: "approve", recordingId: selectedRecording.id, confirmOutdated: outdatedApproved });
            if (response?.devotion) onApproved(response.devotion);
          }}>
          {data?.activeUrl ? "Approve and replace audio" : "Approve and attach audio"}
        </button>}
      </div> : null}
      {busy && <p role="status" className="text-sm">{busy}…</p>}
      {error && <p role="alert" className="text-sm text-clay-700 dark:text-clay-300">{error}</p>}
    </section>
  );
}
