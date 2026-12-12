export const PREFERENCE_PURPOSES = ["giving", "kids", "visitor", "leadership", "announcements"] as const;
export const PREFERENCE_CHANNELS = ["whatsapp", "sms", "email"] as const;

export type PreferencePurpose = (typeof PREFERENCE_PURPOSES)[number];
export type PreferenceChannel = (typeof PREFERENCE_CHANNELS)[number];

export type PreferenceChoice = { purpose: PreferencePurpose; channel: PreferenceChannel; enabled: boolean };

export function normalizePreferenceChoices(value: unknown): PreferenceChoice[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const choices: PreferenceChoice[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const purpose = String((item as { purpose?: string }).purpose ?? "");
    const channel = String((item as { channel?: string }).channel ?? "");
    if (!(PREFERENCE_PURPOSES as readonly string[]).includes(purpose)) continue;
    if (!(PREFERENCE_CHANNELS as readonly string[]).includes(channel)) continue;
    const key = `${purpose}:${channel}`;
    if (seen.has(key)) continue;
    seen.add(key);
    choices.push({ purpose: purpose as PreferencePurpose, channel: channel as PreferenceChannel, enabled: (item as { enabled?: boolean }).enabled === true });
  }
  return choices;
}
