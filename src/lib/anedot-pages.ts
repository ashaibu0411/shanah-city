import { anedotHostedPageUrl } from "@/lib/anedot-activation";
import { anedotActionPageUrl, anedotPublicCheckoutAvailable, anedotWebhookAccepting } from "@/lib/anedot-env";
import { recordedCheckoutFund, type GivingFund } from "@/lib/giving-types";

export type AnedotDestination = "main" | "building" | "covenant";

export const ANEDOT_SOURCE_CODES: Record<AnedotDestination, string> = {
  main: "shanah_city_giving",
  building: "shanah_city_building_fund",
  covenant: "shanah_city_covenant_partners",
};

/** Anedot substitutes {{donation_ids}} on the callback. The value can arrive blank; the return page then uses the signed-in member's own checkout. */
export const ANEDOT_CALLBACK_URL = "https://shanahcity.org/give/return?donation={{donation_ids}}";

export function anedotSourceCode(destination: AnedotDestination) {
  return ANEDOT_SOURCE_CODES[destination];
}

export function anedotDestinationPageUrl(destination: AnedotDestination): string | null {
  if (destination === "building") return anedotHostedPageUrl(process.env.ANEDOT_BUILDING_PAGE_URL);
  if (destination === "covenant") return anedotHostedPageUrl(process.env.ANEDOT_COVENANT_PAGE_URL);
  return anedotActionPageUrl();
}

/** Which approved pages can be opened. URLs stay on the server. */
/** Pastor review can open the three pages while public giving stays off. */
export function anedotPastorReviewReady() {
  return (
    anedotWebhookAccepting() &&
    Boolean(anedotDestinationPageUrl("main")) &&
    Boolean(anedotDestinationPageUrl("building")) &&
    Boolean(anedotDestinationPageUrl("covenant"))
  );
}

export function anedotGivingDestinations() {
  const enabled = anedotPublicCheckoutAvailable();
  return {
    enabled,
    main: enabled && Boolean(anedotDestinationPageUrl("main")),
    building: enabled && Boolean(anedotDestinationPageUrl("building")),
    covenant: enabled && Boolean(anedotDestinationPageUrl("covenant")),
  };
}

/** Covenant Seed uses the existing Covenant Partners page. The stored fund is tithe. */
export function prepareAnedotCheckout(input: {
  fund: GivingFund;
  destination?: string;
}): { fund: GivingFund; destination: AnedotDestination } {
  if (input.fund === "covenant_seed") {
    return { fund: recordedCheckoutFund(input.fund), destination: "covenant" };
  }
  if (input.destination === "building" || input.destination === "covenant" || input.destination === "main") {
    return { fund: input.fund, destination: input.destination };
  }
  return { fund: input.fund, destination: input.fund === "building" ? "building" : "main" };
}

export function resolveAnedotCheckoutTarget(input: {
  fund: GivingFund;
  destination: AnedotDestination;
}):
  | { ok: true; destination: AnedotDestination; pageUrl: string; fund: GivingFund }
  | { ok: false; error: string } {
  if (input.destination === "building" && input.fund !== "building") {
    return { ok: false, error: "Building Fund gifts stay on the Building Fund page." };
  }
  if (input.destination === "main" && input.fund === "building") {
    return { ok: false, error: "Building Fund uses its own giving page." };
  }
  if (input.destination === "covenant" && input.fund !== "tithe") {
    return { ok: false, error: "Covenant Partner gifts are recorded as tithe." };
  }
  const pageUrl = anedotDestinationPageUrl(input.destination);
  if (!pageUrl) {
    const label =
      input.destination === "building"
        ? "Building Fund"
        : input.destination === "covenant"
          ? "Covenant Partners"
          : "Giving";
    return { ok: false, error: `${label} online giving is not connected yet.` };
  }
  return { ok: true, destination: input.destination, pageUrl, fund: input.fund };
}

/**
 * The main Action Page records its own fund when no fund id is sent.
 * Tithe matches that page. Any other fund needs its own Anedot id, or the checkout stays closed.
 */
export function mainPageFundCheckout(fund: GivingFund, fundIdentifier: string | undefined) {
  if (fund === "tithe" || fundIdentifier?.trim()) return { ok: true as const };
  return {
    ok: false as const,
    error: "This fund is not connected to its own Anedot classification, so the checkout was not opened.",
  };
}
