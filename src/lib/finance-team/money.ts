/** Integer cents. User input is parsed from text so 10.10 cannot become 10.099999. */

export function centsFromInput(value: string): number | null {
  const trimmed = value.trim().replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [dollars, fraction = ""] = trimmed.split(".");
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return cents;
}

/** Legacy Float columns. New writes also store amountCents and prefer that on read. */
export function centsFromLegacyFloat(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function dollarsFromCents(cents: number): number {
  return cents / 100;
}

export function formatCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  const dollars = Math.floor(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, "0");
  return `${sign}$${dollars.toLocaleString("en-US")}.${fraction}`;
}

/** A missing processor amount stays "Not recorded". A known total can stand beside gifts whose fee is still unknown. */
export function presentRecordedTotal(cents: number | null, unrecorded = 0): string {
  if (cents == null || (unrecorded > 0 && cents === 0)) return "Not recorded";
  if (unrecorded > 0) return `${formatCents(cents)} · ${unrecorded} not recorded`;
  return formatCents(cents);
}

export function sumCents(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
