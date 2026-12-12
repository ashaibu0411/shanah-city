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

/** US-style phone: last 10 digits when long enough; otherwise all digits. A leading country code 1 is ignored. */
export function normalizePhoneDigits(value?: string | null): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  if (digits.length < 7) return null;
  if ((digits.length === 11 || digits.length === 12) && digits.startsWith("1")) return digits.slice(-10);
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

export function phonesMatch(left?: string | null, right?: string | null): boolean {
  const a = normalizePhoneDigits(left);
  const b = normalizePhoneDigits(right);
  return Boolean(a && b && a === b);
}

/** Keep one display value when both numbers are the same person. Prefer the value that includes the country code. */
export function preferredPhone(primary?: string | null, secondary?: string | null): string | null {
  const first = primary?.trim() || null;
  const second = secondary?.trim() || null;
  if (!first) return second;
  if (!second) return first;
  if (!phonesMatch(first, second)) return first;
  const firstDigits = first.replace(/\D/g, "").length;
  const secondDigits = second.replace(/\D/g, "").length;
  return secondDigits > firstDigits ? second : first;
}

export function normalizeEmailLocalPart(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.indexOf("@");
  if (at < 1) return trimmed;
  const local = trimmed.slice(0, at).replace(/\./g, "").replace(/\+.*$/, "");
  return local;
}