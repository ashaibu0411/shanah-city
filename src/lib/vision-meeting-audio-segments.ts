import { MAX_RECORDING_BYTES, MAX_TRANSCRIPTION_BYTES } from "@/lib/vision-meeting-policy";

type AudioPart = { bytes: Buffer; fileName: string; contentType: string };
type Pcm = { data: Buffer; format: Buffer; blockAlign: number; sampleRate: number; bits: number };

const MAX_PART_SECONDS = 10 * 60;

function invalidWave(): never {
  throw new Error("Recording is not a complete supported PCM WAV file. Export it as PCM WAV or separate complete audio files and try again.");
}

function readPcmWave(bytes: Buffer): Pcm {
  if (bytes.length < 44 || bytes.toString("ascii", 0, 4) !== "RIFF" ||
      bytes.toString("ascii", 8, 12) !== "WAVE" || bytes.readUInt32LE(4) + 8 !== bytes.length) invalidWave();
  let format: Buffer | undefined;
  let data: Buffer | undefined;
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) invalidWave();
    const name = bytes.toString("ascii", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + size;
    const next = end + (size % 2);
    if (next > bytes.length) invalidWave();
    if (name === "fmt ") {
      if (format || size < 16 || bytes.readUInt16LE(start) !== 1) invalidWave();
      format = bytes.subarray(start, start + 16);
    }
    if (name === "data") {
      if (data || !size) invalidWave();
      data = bytes.subarray(start, end);
    }
    offset = next;
  }
  if (!format || !data) invalidWave();
  const channels = format.readUInt16LE(2);
  const sampleRate = format.readUInt32LE(4);
  const blockAlign = format.readUInt16LE(12);
  const bits = format.readUInt16LE(14);
  if (channels < 1 || channels > 8 || sampleRate < 8000 || sampleRate > 192000 ||
      ![8, 16, 24, 32].includes(bits) || blockAlign !== channels * bits / 8 ||
      format.readUInt32LE(8) !== sampleRate * blockAlign || data.length % blockAlign !== 0) invalidWave();
  return { data, format, blockAlign, sampleRate, bits };
}

function createWave(format: Buffer, data: Buffer): Buffer {
  const out = Buffer.alloc(44 + data.length + (data.length % 2));
  out.write("RIFF", 0);
  out.writeUInt32LE(out.length - 8, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  format.copy(out, 20);
  out.write("data", 36);
  out.writeUInt32LE(data.length, 40);
  data.copy(out, 44);
  return out;
}

// Find a relatively quiet 100ms boundary in the last two seconds of a part.
// Never drop or repeat a frame, even if no quiet boundary exists.
function chooseBoundary(pcm: Pcm, start: number, end: number): number {
  const frames = pcm.data.length / pcm.blockAlign;
  if (end >= frames) return frames;
  const window = Math.max(1, Math.floor(pcm.sampleRate / 10));
  const earliest = Math.max(start + window, end - 2 * pcm.sampleRate);
  let best = end;
  let lowest = Infinity;
  const sampleBytes = pcm.bits / 8;
  for (let candidate = end; candidate >= earliest; candidate -= window) {
    let peak = 0;
    for (let f = candidate - window; f < candidate; f++) {
      for (let channel = 0; channel < pcm.blockAlign / sampleBytes; channel++) {
        const at = f * pcm.blockAlign + channel * sampleBytes;
        const value = pcm.bits === 8 ? pcm.data[at]! - 128 : pcm.data.readIntLE(at, sampleBytes);
        peak = Math.max(peak, Math.abs(value));
      }
    }
    if (peak < lowest) {
      best = candidate;
      lowest = peak;
      if (peak === 0) break;
    }
  }
  return best;
}

/**
 * Return complete, independently decodable requests in chronological order.
 * Byte slicing an MP3/WebM/MP4 container is not valid segmentation. Reject
 * unsupported oversized containers until a verified codec path is available.
 */
export function isVisionMeetingWave(input: AudioPart) {
  return /^audio\/(?:x-)?wav(?:;|$)/i.test(input.contentType) ||
    /\.wav$/i.test(input.fileName) || input.bytes.toString("ascii", 0, 4) === "RIFF";
}

export function* visionMeetingTranscriptionParts(input: AudioPart): Generator<AudioPart> {
  if (!input.bytes.length || input.bytes.length > MAX_RECORDING_BYTES) {
    throw new Error("Recording segment is empty or exceeds the 100 MiB storage limit.");
  }
  const isWave = isVisionMeetingWave(input);
  if (!isWave) {
    if (input.bytes.length > MAX_TRANSCRIPTION_BYTES) {
      throw new Error("This audio format is too large for safe transcription. Export as complete audio files under 20 MB, or use PCM WAV. The original recording is unchanged.");
    }
    yield input;
    return;
  }
  const pcm = readPcmWave(input.bytes);
  // Include container overhead, RIFF padding, and room below the 25 MB provider cap.
  const maxFrames = Math.min(pcm.sampleRate * MAX_PART_SECONDS,
    Math.floor((MAX_TRANSCRIPTION_BYTES - 45) / pcm.blockAlign));
  const frames = pcm.data.length / pcm.blockAlign;
  let offset = 0;
  let index = 0;
  while (offset < frames) {
    const end = chooseBoundary(pcm, offset, Math.min(frames, offset + maxFrames));
    yield {
      bytes: createWave(pcm.format, pcm.data.subarray(offset * pcm.blockAlign, end * pcm.blockAlign)),
      fileName: `meeting-part-${++index}.wav`,
      contentType: "audio/wav",
    };
    offset = end;
  }
}
