import { GIVING_FUND_OPTIONS, type GivingFund } from "@/lib/giving-types";

const ALLOWED_FUNDS = new Set<string>(GIVING_FUND_OPTIONS.map((option) => option.value));

const FUND_ALIASES: Record<string, GivingFund> = {
  tithe: "tithe",
  tithes: "tithe",
  offering: "offering",
  general_offering: "offering",
  general_fund: "offering",
  building: "building",
  building_fund: "building",
  covenant: "tithe",
  covenant_partner: "tithe",
  covenant_partners: "tithe",
  thanksgiving: "thanksgiving",
  thanksgiving_offering: "thanksgiving",
  special: "special",
  special_seed: "special",
  special_project: "special",
  missions: "missions",
  missions_and_outreach: "missions",
  missions_outreach: "missions",
  benevolence: "benevolence",
  covenant_seed: "covenant_seed",
  pastor_appreciation: "pastor_appreciation",
  pastorappreciation: "pastor_appreciation",
};

export function anedotFundToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function resolveAnedotFundToGivingFund(
  fund: { id?: string; name?: string; identifier?: string } | null | undefined,
  allowlist: Record<string, string>,
): GivingFund | null {
  if (!fund) return null;
  const keys = [fund.identifier, fund.id, fund.name].filter(Boolean) as string[];
  for (const key of keys) {
    const mapped = allowlist[key];
    if (mapped && ALLOWED_FUNDS.has(mapped)) return mapped as GivingFund;
  }
  for (const key of keys) {
    const alias = FUND_ALIASES[anedotFundToken(key)];
    if (alias) return alias;
  }
  return null;
}

/** Building Fund and Covenant Partners pages classify a gift when Anedot sends no fund. */
export function anedotFundForPageName(pageName: string | null | undefined): GivingFund | null {
  const token = anedotFundToken(pageName ?? "");
  if (!token) return null;
  if (token === "building" || token === "building_fund" || token.includes("building_fund") || token.endsWith("_building")) {
    return "building";
  }
  if (
    token === "covenant" ||
    token === "covenant_partner" ||
    token === "covenant_partners" ||
    token.includes("covenant_partner")
  ) {
    return "tithe";
  }
  return null;
}

export function resolveIntentFundOrNull(fund: string): GivingFund | null {
  return ALLOWED_FUNDS.has(fund) ? (fund as GivingFund) : null;
}
