import { givingRecordEffectiveAmount, givingRecordCountsTowardTotals } from "@/lib/giving-effective-amount";

export type GivingFund =
  | "tithe"
  | "offering"
  | "missions"
  | "building"
  | "special"
  | "covenant_seed"
  | "thanksgiving"
  | "benevolence"
  | "pastor_appreciation"
  | "other";

export type GivingMethod =
  | "zeffy"
  | "paypal"
  | "cashapp"
  | "venmo"
  | "zelle"
  | "cash"
  | "check"
  | "in-person"
  | "website"
  | "stripe"
  | "anedot"
  | "other";

export type GivingRecord = {
  id: string;
  userId?: string | null;
  donorName: string;
  donorEmail?: string | null;
  amount: number;
  /** Remaining tax-countable amount after partial Anedot reversals; defaults to amount. */
  effectiveAmount?: number | null;
  anedotReversalStatus?: "none" | "partial" | "full" | null;
  currency: string;
  fund: GivingFund;
  method: GivingMethod;
  givenOn: string;
  campusId?: string | null;
  notes?: string | null;
  source?: "manual" | "stripe" | "anedot";
  stripeSessionId?: string | null;
  stripeInvoiceId?: string | null;
  anedotDonationId?: string | null;
  recordedBy: string;
  recordedByName: string;
  thankYouSentAt?: string | null;
  /** Fund amount when a donor-covered fee is stored separately from the charge. */
  contributionAmount?: number;
  coveredFeeAmount?: number;
  /** Processor fee withheld from the gift, when the ledger reports it. */
  processingFeeAmount?: number;
  processingFeeKnown?: boolean;
  chargedAmount?: number;
  createdAt: string;
  updatedAt: string;
};

export type GivingReportSummary = {
  totalAmount: number;
  count: number;
  byFund: Record<string, number>;
  byMethod: Record<string, number>;
};

export const GIVING_FUND_OPTIONS: { value: GivingFund; label: string }[] = [
  { value: "tithe", label: "Tithes" },
  { value: "offering", label: "Offering" },
  { value: "missions", label: "Missions & Outreach" },
  { value: "building", label: "Building Fund" },
  { value: "special", label: "Special Seed" },
  { value: "covenant_seed", label: "Covenant Seed" },
  { value: "thanksgiving", label: "Thanksgiving Offering" },
  { value: "benevolence", label: "Benevolence" },
  { value: "pastor_appreciation", label: "Pastor Appreciation" },
  { value: "other", label: "Other" },
];

export const GIVING_METHOD_OPTIONS: { value: GivingMethod; label: string }[] = [
  { value: "zeffy", label: "Zeffy" },
  { value: "paypal", label: "PayPal" },
  { value: "cashapp", label: "Cash App" },
  { value: "venmo", label: "Venmo" },
  { value: "zelle", label: "Zelle" },
  { value: "cash", label: "Cash" },
  { value: "check", label: "Check" },
  { value: "in-person", label: "In person" },
  { value: "website", label: "Website" },
  { value: "stripe", label: "Stripe (online)" },
  { value: "anedot", label: "Anedot (hosted)" },
  { value: "other", label: "Other" },
];

export const GIVING_CHECKOUT_FUNDS = GIVING_FUND_OPTIONS.filter(
  (option) => option.value !== "other",
);

export const GIVING_AMOUNT_PRESETS = [25, 50, 100, 250, 500] as const;

export type GivingCheckoutFrequency = "once" | "weekly" | "biweekly" | "monthly";

export const GIVING_CHECKOUT_FREQUENCIES: {
  value: GivingCheckoutFrequency;
  label: string;
  suffix: string;
}[] = [
  { value: "once", label: "One-time", suffix: "" },
  { value: "weekly", label: "Weekly", suffix: "/wk" },
  { value: "biweekly", label: "Every 2 weeks", suffix: "/2 wks" },
  { value: "monthly", label: "Monthly", suffix: "/mo" },
];

/** New Covenant Seed checkouts are the Covenant Partners commitment and are stored as tithe. */
export function recordedCheckoutFund(fund: GivingFund): GivingFund {
  return fund === "covenant_seed" ? "tithe" : fund;
}

export function isRecurringCheckoutFrequency(
  frequency: GivingCheckoutFrequency,
): frequency is Exclude<GivingCheckoutFrequency, "once"> {
  return frequency !== "once";
}

export function recurringGiftNote(frequency?: string | null) {
  switch (frequency) {
    case "weekly":
      return "Weekly recurring gift";
    case "biweekly":
      return "Bi-weekly recurring gift";
    case "monthly":
      return "Monthly recurring gift";
    default:
      return "Recurring gift";
  }
}

export function normalizeGivingEmail(email?: string | null) {
  return email?.trim().toLowerCase() || undefined;
}

export function fundLabel(fund: string) {
  return GIVING_FUND_OPTIONS.find((option) => option.value === fund)?.label ?? fund;
}

export function methodLabel(method: string) {
  return GIVING_METHOD_OPTIONS.find((option) => option.value === method)?.label ?? method;
}

export function summarizeGivingRecords(records: GivingRecord[]): GivingReportSummary {
  const byFund: Record<string, number> = {};
  const byMethod: Record<string, number> = {};
  let totalAmount = 0;

  let count = 0;
  for (const record of records) {
    const effective = givingRecordEffectiveAmount(record);
    if (!givingRecordCountsTowardTotals(record)) continue;
    count += 1;
    totalAmount += effective;
    byFund[record.fund] = (byFund[record.fund] ?? 0) + effective;
    byMethod[record.method] = (byMethod[record.method] ?? 0) + effective;
  }

  return {
    totalAmount: Math.round(totalAmount * 100) / 100,
    count,
    byFund,
    byMethod,
  };
}

export function givingRecordsToCsv(records: GivingRecord[]) {
  const headers = [
    "Date",
    "Donor",
    "Email",
    "Amount",
    "Currency",
    "Fund",
    "Method",
    "Campus",
    "Notes",
    "Recorded by",
    "Recorded at",
  ];

  const rows = records.map((record) => [
    record.givenOn,
    record.donorName,
    record.donorEmail ?? "",
    record.amount.toFixed(2),
    record.currency,
    fundLabel(record.fund),
    methodLabel(record.method),
    record.campusId ?? "",
    record.notes ?? "",
    record.recordedByName,
    record.createdAt,
  ]);

  return [headers, ...rows]
    .map((row) =>
      row
        .map((cell) => {
          const value = String(cell);
          if (value.includes(",") || value.includes('"') || value.includes("\n")) {
            return `"${value.replace(/"/g, '""')}"`;
          }
          return value;
        })
        .join(","),
    )
    .join("\n");
}
