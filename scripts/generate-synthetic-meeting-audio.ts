import { mkdir, writeFile } from "fs/promises";
import { dirname, resolve } from "path";

type Options = {
  out: string;
  minutes: number;
  sampleRate: number;
};

function parseArgs(): Options {
  const args = process.argv.slice(2);
  const outIndex = args.indexOf("--out");
  const minutesIndex = args.indexOf("--minutes");
  const sampleRateIndex = args.indexOf("--sample-rate");
  if (outIndex === -1 || !args[outIndex + 1]) {
    throw new Error("Usage: tsx scripts/generate-synthetic-meeting-audio.ts --out <path.wav> --minutes <n> [--sample-rate 8000]");
  }
  const minutes = Number(args[minutesIndex + 1] || 30);
  const sampleRate = Number(args[sampleRateIndex + 1] || 8000);
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 240) {
    throw new Error("Minutes must be between 1 and 240.");
  }
  if (!Number.isFinite(sampleRate) || sampleRate < 8000 || sampleRate > 48000) {
    throw new Error("Sample rate must be between 8000 and 48000.");
  }
  return {
    out: resolve(args[outIndex + 1]),
    minutes: Math.trunc(minutes),
    sampleRate: Math.trunc(sampleRate),
  };
}

function wavHeader(totalSamples: number, sampleRate: number) {
  const channels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * channels * bitsPerSample / 8;
  const blockAlign = channels * bitsPerSample / 8;
  const dataSize = totalSamples * blockAlign;
  const chunkSize = 36 + dataSize;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(chunkSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);
  return { header, dataSize };
}

async function main() {
  const options = parseArgs();
  const seconds = options.minutes * 60;
  const totalSamples = seconds * options.sampleRate;
  const { header, dataSize } = wavHeader(totalSamples, options.sampleRate);
  await mkdir(dirname(options.out), { recursive: true });
  const silence = Buffer.alloc(dataSize, 0);
  await writeFile(options.out, Buffer.concat([header, silence]));
  const sizeMb = Number(((44 + dataSize) / 1024 / 1024).toFixed(2));
  console.log("SYNTHETIC_MEETING_AUDIO_WRITTEN", {
    out: options.out,
    minutes: options.minutes,
    sampleRate: options.sampleRate,
    sizeMb,
  });
}

main().catch((error) => {
  console.error("SYNTHETIC_MEETING_AUDIO_FAILED", {
    error: error instanceof Error ? error.message : "Unknown error",
  });
  process.exit(1);
});
