import { anedotHostedPageUrl } from "@/lib/anedot-activation";
import { anedotActionPageUrl, anedotPublicCheckoutAvailable } from "@/lib/anedot-env";
import type { GivingFund } from "@/lib/giving-types";

export type AnedotDestination = "main" | "building" | "covenant";

export function anedotDestinationPageUrl(destination: AnedotDestination): string | null {
  if (destination === "building") return anedotHostedPageUrl(process.env.ANEDOT_BUILDING_PAGE_URL);
  if (destination === "covenant") return anedotHostedPageUrl(process.env.ANEDOT_COVENANT_PAGE_URL);
  return anedotActionPageUrl();
}

/** Which approved pages can be opened. URLs stay on the server. */
export function anedotGivingDestinations() {
  const enabled = anedotPublicCheckoutAvailable();
  return {
    enabled,
    main: enabled && Boolean(anedotDestinationPageUrl("main")),
    building: enabled && Boolean(anedotDestinationPageUrl("building")),
    covenant: enabled && Boolean(anedotDestinationPageUrl("covenant")),
  };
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
