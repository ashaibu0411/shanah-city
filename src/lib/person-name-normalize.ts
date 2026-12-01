/** Normalize person names for duplicate comparison (not display). */
export function normalizePersonName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function personNameTokens(value: string): string[] {
  const normalized = normalizePersonName(value);
  if (!normalized) return [];
  return normalized.split(" ").filter(Boolean);
}

/** US-style phone: last 10 digits when long enough; otherwise all digits. */
export function normalizePhoneDigits(value?: string | null): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  if (digits.length < 7) return null;
  if (digits.length === 11 && digits.startsWith("1")) return digits.slice(1);
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

export function normalizeEmailLocalPart(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.indexOf("@");
  if (at < 1) return trimmed;
  const local = trimmed.slice(0, at).replace(/\./g, "").replace(/\+.*$/, "");
  return local;
}