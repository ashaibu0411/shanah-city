export type FinanceFundDefinition = {
  key: string;
  label: string;
  restricted: boolean;
  aliases: string[];
  system: boolean;
};

/** Existing GivingRecord keys stay valid. Labels match the finance catalog. */
export const SYSTEM_FUNDS: FinanceFundDefinition[] = [
  { key: "offering", label: "Offering", restricted: false, aliases: ["offering"], system: true },
  { key: "tithe", label: "Tithes", restricted: false, aliases: ["tithe", "tithes"], system: true },
  { key: "covenant_seed", label: "Covenant Seed", restricted: true, aliases: ["covenant_seed"], system: true },
  { key: "building", label: "Building Fund", restricted: true, aliases: ["building"], system: true },
  { key: "thanksgiving", label: "Thanksgiving Offering", restricted: true, aliases: ["thanksgiving"], system: true },
  { key: "special", label: "Special Seed", restricted: true, aliases: ["special", "special_seed"], system: true },
  { key: "missions", label: "Missions & Outreach", restricted: true, aliases: ["missions"], system: true },
  { key: "other", label: "Other", restricted: false, aliases: ["other", "pastor_appreciation"], system: true },
];

export function canonicalFundKey(value: string, extra: FinanceFundDefinition[] = []): string | null {
  const token = value.trim().toLowerCase().replace(/\s+/g, "_");
  const funds = [...SYSTEM_FUNDS, ...extra];
  const match = funds.find((fund) => fund.key === token || fund.aliases.includes(token));
  return match?.key ?? null;
}

export function fundLabel(key: string, extra: FinanceFundDefinition[] = []): string {
  const canonical = canonicalFundKey(key, extra) ?? key;
  return [...SYSTEM_FUNDS, ...extra].find((fund) => fund.key === canonical)?.label ?? key;
}

export function isRestrictedFund(key: string, extra: FinanceFundDefinition[] = []): boolean {
  const canonical = canonicalFundKey(key, extra) ?? key;
  return [...SYSTEM_FUNDS, ...extra].find((fund) => fund.key === canonical)?.restricted ?? false;
}

export function validateCustomFund(input: { key: string; label: string }): string | null {
  const key = input.key.trim().toLowerCase().replace(/\s+/g, "_");
  if (!/^[a-z][a-z0-9_]{1,40}$/.test(key)) return "Use a short fund key starting with a letter.";
  if (SYSTEM_FUNDS.some((fund) => fund.key === key || fund.aliases.includes(key))) {
    return "That fund already exists.";
  }
  if (!input.label.trim()) return "A fund name is required.";
  return null;
}
