export type FinanceFundDefinition = {
  key: string;
  label: string;
  restricted: boolean;
  aliases: string[];
  system: boolean;
  active?: boolean;
  sortOrder?: number;
};

/** Existing GivingRecord keys stay valid. Labels match the finance catalog. */
export const SYSTEM_FUNDS: FinanceFundDefinition[] = [
  { key: "offering", label: "Offering", restricted: false, aliases: ["offering"], system: true },
  { key: "tithe", label: "Tithes", restricted: false, aliases: ["tithe", "tithes"], system: true },
  { key: "covenant_seed", label: "Covenant Seed", restricted: true, aliases: ["covenant_seed"], system: true },
  { key: "building", label: "Building Fund", restricted: true, aliases: ["building"], system: true },
  { key: "thanksgiving", label: "Thanksgiving Offering", restricted: true, aliases: ["thanksgiving"], system: true },
  { key: "special", label: "Special Seed", restricted: true, aliases: ["special", "special_seed"], system: true },
  { key: "missions", label: "Missions & Outreach", restricted: true, aliases: ["missions", "missions_and_outreach"], system: true },
  { key: "benevolence", label: "Benevolence", restricted: true, aliases: ["benevolence"], system: true },
  { key: "pastor_appreciation", label: "Pastor Appreciation", restricted: true, aliases: ["pastor_appreciation"], system: true },
  { key: "other", label: "Other", restricted: false, aliases: ["other"], system: true },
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

export function fundKeyFromLabel(label: string): string | null {
  let key = label.trim().toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (!key) return null;
  if (!/^[a-z]/.test(key)) key = `fund_${key}`;
  key = key.slice(0, 40).replace(/_+$/g, "");
  return /^[a-z][a-z0-9_]{1,40}$/.test(key) ? key : null;
}

export function findCatalogFund(label: string, extra: FinanceFundDefinition[] = []): FinanceFundDefinition | null {
  const token = label.trim().toLowerCase();
  const key = fundKeyFromLabel(label);
  return [...SYSTEM_FUNDS, ...extra].find((fund) => fund.label.toLowerCase() === token || fund.key === key || fund.aliases.includes(token.replace(/\s+/g, "_"))) ?? null;
}

/** System categories, including Building Fund, then active custom categories. */
export function countableFunds(extra: FinanceFundDefinition[] = []): FinanceFundDefinition[] {
  const systemKeys = new Set(SYSTEM_FUNDS.flatMap((fund) => [fund.key, ...fund.aliases]));
  const custom = extra
    .filter((fund) => fund.active !== false && !fund.system && !systemKeys.has(fund.key))
    .sort((left, right) => (left.sortOrder ?? 0) - (right.sortOrder ?? 0) || left.label.localeCompare(right.label));
  return [...SYSTEM_FUNDS, ...custom];
}

export function reorderCustomKeys(keys: string[], key: string, direction: -1 | 1): string[] | null {
  const index = keys.indexOf(key);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= keys.length) return null;
  const copy = [...keys];
  const [moved] = copy.splice(index, 1);
  copy.splice(next, 0, moved);
  return copy;
}
