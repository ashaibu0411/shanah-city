import { cert } from "firebase-admin/app";
import { DEVOTION_VOICES, devotionSsml, type DevotionChapter } from "@/lib/devotion-narration";

type Sections = Parameters<typeof devotionSsml>[0];
type NarrationRequest = { sections: Sections; voice: string; speed: number };
export type DevotionNarrationProvider = {
  id: string;
  available: () => boolean;
  synthesize: (input: NarrationRequest) => Promise<{ bytes: Buffer; chapters: DevotionChapter[] }>;
};

const googleNeural: DevotionNarrationProvider = {
  id: "google-neural2",
  available: () => process.env.DEVOTION_NARRATION_ENABLED === "true" && Boolean(process.env.DEVOTION_NARRATION_GOOGLE_CREDENTIALS?.trim()),
  async synthesize({ sections, voice, speed }) {
    if (!googleNeural.available() || !DEVOTION_VOICES.some((option) => option.id === voice)) {
      throw new Error("Narration is unavailable.");
    }
    const ssml = devotionSsml(sections);
    if (Buffer.byteLength(ssml) > 5000) throw new Error("This devotion exceeds the narration request limit. Upload a recording for this entry.");
    const credential = cert(JSON.parse(process.env.DEVOTION_NARRATION_GOOGLE_CREDENTIALS!));
    const token = await credential.getAccessToken();
    const response = await fetch("https://texttospeech.googleapis.com/v1beta1/text:synthesize", {
      method: "POST",
      headers: { Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        input: { ssml },
        voice: {
          languageCode: DEVOTION_VOICES.find((option) => option.id === voice)?.languageCode ?? "en-US",
          name: voice,
        },
        audioConfig: { audioEncoding: "MP3", speakingRate: speed },
        enableTimePointing: ["SSML_MARK"],
      }),
      signal: AbortSignal.timeout(40_000),
    });
    if (!response.ok) throw new Error("The narration provider could not complete this request.");
    const result = await response.json();
    if (typeof result.audioContent !== "string" || !result.audioContent) throw new Error("The narration provider returned no audio.");
    const chapters = (Array.isArray(result.timepoints) ? result.timepoints : []).flatMap(
      ({ markName, timeSeconds }: { markName: string; timeSeconds: number }) => {
        const match = /^section(\d+)$/.exec(markName);
        const label = match ? sections[Number(match[1])]?.label : undefined;
        return label && Number.isFinite(timeSeconds) && timeSeconds >= 0 ? [{ label, seconds: timeSeconds }] : [];
      },
    );
    return { bytes: Buffer.from(result.audioContent, "base64"), chapters };
  },
};

export function devotionNarrationProvider(): DevotionNarrationProvider {
  return googleNeural;
}
