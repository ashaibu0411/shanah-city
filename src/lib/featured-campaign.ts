import { buildingCampaign, buildingGiftUrl } from "./building-campaign";

export const featuredGiftAmount = 100;
export const featuredGiftCount = buildingCampaign.goal / featuredGiftAmount;
export const featuredGiftHref = buildingGiftUrl(featuredGiftAmount);

export const featuredInvitation =
  "I'm supporting Shanah City's Going Home Building Fund to help build a permanent church home for generations in Aurora. Would you consider giving $100 (or any amount) and sharing the vision? Learn more and give securely: " +
  buildingCampaign.canonical;

export const featuredWhatsAppHref = "https://wa.me/?text=" + encodeURIComponent(featuredInvitation);

/** No recipient is preselected. The operating system opens a draft, never sends it. */
export function featuredSmsHref(isAppleMobile = false): string {
  return (isAppleMobile ? "sms:&body=" : "sms:?body=") + encodeURIComponent(featuredInvitation);
}
