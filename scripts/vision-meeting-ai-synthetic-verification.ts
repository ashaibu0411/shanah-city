import { basename, extname, resolve } from "path";
import { readFile } from "fs/promises";
import { randomUUID } from "crypto";
import {
  generateVisionMeetingDraft,
  isVisionMeetingAISyntheticVerificationConfigured,
  transcribeVisionMeetingAudio,
  visionMeetingAISyntheticConfigHint,
} from "@/lib/vision-meeting-ai";
import {
  deletePrivateVisionMeetingRecording,
  isVisionMeetingStorageWritable,
  readPrivateVisionMeetingRecording,
  savePrivateVisionMeetingRecording,
  visionMeetingStorageConfigHint,
} from "@/lib/vision-meeting-private-storage";
import { validRecording } from "@/lib/vision-meeting-policy";

function arg(name: string) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  return process.argv[index + 1] ?? null;
}

function allArgs(name: string) {
  const values: string[] = [];
  for (let i = 0; i < process.argv.length; i += 1) {
    if (process.argv[i] === name && process.argv[i + 1]) values.push(process.argv[i + 1]!);
  }
  return values;
}

function extensionToType(fileName: string) {
  const extension = extname(fileName).toLowerCase();
  if (extension === ".mp3") return "audio/mpeg";
  if (extension === ".wav") return "audio/wav";
  if (extension === ".m4a") return "audio/m4a";
  if (extension === ".aac") return "audio/aac";
  if (extension === ".ogg") return "audio/ogg";
  if (extension === ".mp4") return "audio/mp4";
  return "audio/webm";
}

async function main() {
  const audioArgs = allArgs("--audio").map((value) => resolve(value));
  const strict = process.argv.includes("--strict");
  const minLongMb = Number(arg("--min-long-mb") || "30");
  if (audioArgs.length === 0) {
    console.error("Usage: tsx scripts/vision-meeting-ai-synthetic-verification.ts --audio <path> [--audio <path>] [--strict]");
    process.exit(1);
  }

  const storageReady = isVisionMeetingStorageWritable();
  const aiReady = isVisionMeetingAISyntheticVerificationConfigured();
  console.log("VISION_MEETING_SYNTHETIC_VERIFY", {
    storageReady,
    aiReady,
    storageHint: storageReady ? null : visionMeetingStorageConfigHint(),
    aiHint: aiReady ? null : visionMeetingAISyntheticConfigHint(),
    files: audioArgs.length,
  });

  if (!storageReady) {
    console.error("Storage is not configured:", visionMeetingStorageConfigHint());
    process.exit(1);
  }

  let longRecordingObserved = false;
  let transcript = "";
  for (const filePath of audioArgs) {
    const bytes = await readFile(filePath);
    const name = basename(filePath);
    const type = extensionToType(name);
    const mb = Number((bytes.length / 1024 / 1024).toFixed(2));
    if (mb >= minLongMb) longRecordingObserved = true;
    if (!validRecording({ size: bytes.length, type })) {
      throw new Error(`Unsupported or oversized recording: ${name} (${type}, ${mb} MB).`);
    }
    const meetingId = `synthetic-${Date.now()}-${randomUUID()}`;
    const ref = await savePrivateVisionMeetingRecording({
      meetingId,
      fileName: name,
      contentType: type,
      bytes,
    });
    const readBack = await readPrivateVisionMeetingRecording(ref);
    if (!readBack || readBack.length !== bytes.length) {
      throw new Error(`Private storage read-back failed for ${name}.`);
    }
    await deletePrivateVisionMeetingRecording(ref);
    console.log("STORAGE_OK", { file: name, mb, refPrefix: ref.split("/")[0] + "//" });
    if (!transcript && aiReady) {
      const transcribed = await transcribeVisionMeetingAudio({
        bytes,
        fileName: name,
        contentType: type,
      });
      transcript = transcribed.transcript.trim();
      console.log("TRANSCRIBE_OK", {
        file: name,
        provider: transcribed.provider,
        model: transcribed.model,
        chars: transcript.length,
      });
    }
  }

  if (!longRecordingObserved) {
    const message = `No recording reached long-meeting threshold (${minLongMb} MB).`;
    if (strict) throw new Error(message);
    console.log("LONG_MEETING_WARN", { message });
  } else {
    console.log("LONG_MEETING_OK", { minLongMb });
  }

  if (!aiReady) {
    if (strict) {
      throw new Error("AI is not configured for synthetic verification. " + visionMeetingAISyntheticConfigHint());
    }
    console.log("AI_SKIPPED", { reason: visionMeetingAISyntheticConfigHint() });
    return;
  }

  if (!transcript) {
    throw new Error("No transcription text produced from provided synthetic recordings.");
  }

  const draft = await generateVisionMeetingDraft({
    transcript,
    meetingTitle: "Synthetic Leadership Meeting Verification",
    meetingOn: "2026-12-20",
    knownMinistries: ["churchwide", "cares", "worship", "kids", "operations"],
  });

  console.log("AI_DRAFT_OK", {
    minutesChars: draft.minutesMarkdown.length,
    ministries: draft.ministries.length,
    decisions: draft.decisions.length,
    recommendations: draft.recommendations.length,
    actionItems: draft.actionItems.length,
  });
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Unknown verification failure.";
  console.error("VISION_MEETING_SYNTHETIC_VERIFY_FAILED", { error: message });
  process.exit(1);
});
