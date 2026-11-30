import type { Devotion } from "@/lib/types";
import { devotionNarrationSections } from "@/lib/devotion-narration";

export function buildDevotionListenScript(devotion: Devotion) {
  return devotionNarrationSections(devotion)
    .map(({ label, text }) => /prayer|declaration|further stud/i.test(label) ? `${label}. ${text}` : text)
    .join(" ... ");
}

export function splitDevotionListenChunks(script: string, maxLength = 180) {
  const sentences = script.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    const next = current ? `${current} ${sentence}` : sentence;
    if (next.length > maxLength && current) {
      chunks.push(current);
      current = sentence;
    } else {
      current = next;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}
