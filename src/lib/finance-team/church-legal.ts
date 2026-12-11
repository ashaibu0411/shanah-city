import { site } from "@/lib/site";

/** Stored in FinanceSetting. Not printed on the public website. */
export const CHURCH_EIN_SETTING = "church.ein";
export const DEFAULT_CHURCH_EIN = "82-4763392";

export function normalizeChurchEin(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 9) return null;
  return `${digits.slice(0, 2)}-${digits.slice(2)}`;
}

export function canEditChurchEin(actor: { isSeniorPastor?: boolean; canManageAccess?: boolean; roles?: readonly string[] }) {
  return Boolean(actor.isSeniorPastor || actor.canManageAccess || actor.roles?.includes("director"));
}

export function churchLetterhead(ein: string | null) {
  const tax = ein ? ` EIN ${ein}.` : "";
  return `${site.heroChurchName}, ${site.address}. ${site.phone}. ${site.email}.${tax}`;
}

export function contributionStatementLanguage(ein: string | null) {
  return `This statement lists contributions recorded by ${churchLetterhead(ein)} Cash, check, and other in-person gifts are included after Finance verification. Online gifts are included after refunds. The total is giving credit, not the original charge before a refund. Processing fees and other non-contribution charges are not charitable contributions. No goods or services were provided in return, other than intangible religious benefits. Deductibility depends on your circumstances and on the church's tax-exempt status. A draft is not issued and is not sent until Finance approves it. This is not a complete accounting statement.`;
}

export function charitableAcknowledgment(ein = DEFAULT_CHURCH_EIN) {
  return `Thank you for your generous contribution to Shanah City. Your giving helps us advance the Kingdom of God and make a lasting impact in our community. We deeply appreciate your faithfulness and partnership. God bless you abundantly. — Shanah City Finance Team ${churchLetterhead(ein)} No goods or services were provided in return, other than intangible religious benefits.`;
}
