const SECTIONS = new Set([
  "",
  "record",
  "count",
  "sheets",
  "pending",
  "activity",
  "reports",
  "reconcile",
  "reconciliation",
  "payouts",
  "giving-reconciliation",
  "service-counts/reconciliation",
  "donors",
  "thanks",
  "statements",
  "settings",
  "categories",
  "covenant",
  "access",
  "more",
]);

const LABELS: Record<string, string> = {
  "": "Finance",
  more: "More",
  record: "Record a gift",
  count: "Sunday count",
  sheets: "Service counts",
  pending: "Pending review",
  activity: "Activity",
  reports: "Reports",
  reconcile: "Processor Reconciliation",
  reconciliation: "Processor Reconciliation",
  payouts: "Payouts and bank",
  "giving-reconciliation": "Giving Reconciliation",
  "service-counts/reconciliation": "Service Count Reconciliation",
  donors: "Donors",
  thanks: "Thank-you",
  statements: "Statements",
  settings: "Finance settings",
  categories: "Offering categories",
  covenant: "Covenant Partners",
  access: "Finance Team Access",
};

const PARENTS: Record<string, string> = {
  record: "",
  count: "sheets",
  sheets: "",
  pending: "",
  activity: "",
  reports: "",
  reconcile: "reports",
  reconciliation: "reports",
  payouts: "reports",
  "giving-reconciliation": "",
  "service-counts/reconciliation": "sheets",
  donors: "",
  thanks: "",
  statements: "",
  settings: "more",
  categories: "settings",
  covenant: "",
  access: "more",
};

export function financeLabel(section: string) {
  return LABELS[section] ?? "Finance";
}

export function financeHref(section: string, sample = false, query: Record<string, string> = {}) {
  const requested = section === "reconcile" ? "reconciliation" : section;
  const safe = SECTIONS.has(requested) ? requested : "";
  const path = safe === "more" || safe === "" ? "/finance" : `/finance/${safe}`;
  const params = new URLSearchParams();
  if (sample) params.set("sample", "1");
  if (safe === "more") params.set("more", "1");
  for (const [key, value] of Object.entries(query)) {
    if (key === "sample" || !value) continue;
    if (!/^[a-z]+$/.test(key)) continue;
    if (key === "from" && !SECTIONS.has(value)) continue;
    params.set(key, value.slice(0, 80));
  }
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

export function safeFinanceFrom(value: string | null | undefined) {
  const from = (value ?? "").trim();
  return SECTIONS.has(from) ? from : "";
}

/** Parent for a Finance screen. Never returns a route outside Finance. */
export function financeParent(section: string, options: { sample?: boolean; from?: string; memberId?: string } = {}) {
  const sample = Boolean(options.sample);
  if (section === "donors" && options.memberId) {
    return { href: financeHref("donors", sample), label: "Donors" };
  }
  const from = safeFinanceFrom(options.from);
  if (section === "record" && from && from !== "record") {
    return { href: financeHref(from, sample), label: financeLabel(from) };
  }
  const parent = PARENTS[section] ?? "";
  return { href: financeHref(parent, sample), label: financeLabel(parent) };
}
