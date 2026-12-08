/**
 * Turn one stored gift and the Stripe objects retrieved for that gift
 * into a charge observation. A subscription checkout is not assumed to
 * have a PaymentIntent. A later invoice on the same subscription is never used.
 */

export type StripeChargeNode = {
  id?: string;
  amount?: number;
  amount_refunded?: number;
  currency?: string;
  disputed?: boolean;
  created?: number;
  balance_transaction?: {
    id?: string;
    fee?: number;
    net?: number;
    status?: string;
    currency?: string;
    payout?: string | null;
  } | string | null;
};

export type StripeInvoicePaymentNode = {
  status?: string;
  currency?: string;
  amount_paid?: number | null;
  is_default?: boolean;
  invoice?: string | null;
  payment?: {
    type?: string;
    payment_intent?: { latest_charge?: StripeChargeNode | string | null } | string | null;
    charge?: StripeChargeNode | string | null;
  };
};

export type StripeGiftObjects = {
  contributionCents: number;
  givenOn: string;
  reference: string | null;
  lookup: "ok" | "not_found" | "unavailable";
  testReference?: boolean;
  session?: {
    id?: string;
    mode?: string | null;
    payment_status?: string | null;
    status?: string | null;
    currency?: string | null;
    invoiceId?: string | null;
    payment_intent?: { latest_charge?: StripeChargeNode | string | null } | string | null;
  } | null;
  invoice?: {
    id?: string;
    status?: string | null;
    currency?: string | null;
    amount_paid?: number | null;
    paidAt?: number | null;
    charge?: StripeChargeNode | string | null;
    payment_intent?: { latest_charge?: StripeChargeNode | string | null } | string | null;
    payments?: StripeInvoicePaymentNode[];
  } | null;
  payout?: { id: string; status: string; arrivalDate: string | null } | null;
};

export type ResolvedStripeGift = {
  lookup: "ok" | "not_found" | "unavailable";
  chargeObserved: boolean;
  chargeAmountCents: number | null;
  amountRefundedCents: number | null;
  balanceTransactionId: string | null;
  balanceFeeCents: number | null;
  balanceNetCents: number | null;
  balanceStatus: string | null;
  payoutId: string | null;
  reasonOverride: string | null;
  testReference: boolean;
  dateConflict: boolean;
  disputeOpen: boolean;
  objectKind: string;
  paymentStatus: string;
  payoutDetail: string | null;
};

function chargeNode(value: StripeChargeNode | string | null | undefined): StripeChargeNode | null {
  return value && typeof value === "object" ? value : null;
}

function denverDate(unix: number) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(unix * 1000));
}

function daysApart(a: string, b: string) {
  const left = /^(\d{4})-(\d{2})-(\d{2})$/.exec(a);
  const right = /^(\d{4})-(\d{2})-(\d{2})$/.exec(b);
  if (!left || !right) return 99;
  const leftUtc = Date.UTC(Number(left[1]), Number(left[2]) - 1, Number(left[3]));
  const rightUtc = Date.UTC(Number(right[1]), Number(right[2]) - 1, Number(right[3]));
  return Math.abs(leftUtc - rightUtc) / 86_400_000;
}

function fromCharge(charge: StripeChargeNode | null, payout: StripeGiftObjects["payout"]): Pick<ResolvedStripeGift, "chargeObserved" | "chargeAmountCents" | "amountRefundedCents" | "balanceTransactionId" | "balanceFeeCents" | "balanceNetCents" | "balanceStatus" | "payoutId" | "disputeOpen" | "payoutDetail"> {
  if (!charge || typeof charge.amount !== "number") {
    return {
      chargeObserved: false,
      chargeAmountCents: null,
      amountRefundedCents: null,
      balanceTransactionId: null,
      balanceFeeCents: null,
      balanceNetCents: null,
      balanceStatus: null,
      payoutId: null,
      disputeOpen: false,
      payoutDetail: null,
    };
  }
  const txn = charge.balance_transaction && typeof charge.balance_transaction === "object" ? charge.balance_transaction : null;
  const payoutId = typeof txn?.payout === "string" ? txn.payout : payout?.id ?? null;
  let payoutDetail: string | null = null;
  if (payout && payoutId && payout.id === payoutId) {
    if (payout.status === "paid") payoutDetail = payout.arrivalDate ? `Paid processor payout, arrival ${payout.arrivalDate}` : "Paid processor payout";
    else if (payout.status === "pending" || payout.status === "in_transit") payoutDetail = "Pending processor payout";
  }
  return {
    chargeObserved: true,
    chargeAmountCents: charge.amount,
    amountRefundedCents: typeof charge.amount_refunded === "number" ? charge.amount_refunded : null,
    balanceTransactionId: typeof txn?.id === "string" ? txn.id : null,
    balanceFeeCents: txn && typeof txn.fee === "number" ? txn.fee : null,
    balanceNetCents: txn && typeof txn.net === "number" ? txn.net : null,
    balanceStatus: typeof txn?.status === "string" ? txn.status : null,
    payoutId,
    disputeOpen: charge.disputed === true,
    payoutDetail,
  };
}

function paymentCharge(payment: StripeInvoicePaymentNode): StripeChargeNode | null {
  const intent = payment.payment?.payment_intent;
  const fromIntent = intent && typeof intent === "object" ? chargeNode(intent.latest_charge) : null;
  if (fromIntent) return fromIntent;
  return chargeNode(payment.payment?.charge);
}

function invoiceIdOf(payment: StripeInvoicePaymentNode) {
  return typeof payment.invoice === "string" ? payment.invoice : null;
}

function chooseInvoiceCharge(invoice: NonNullable<StripeGiftObjects["invoice"]>, contributionCents: number): { charge: StripeChargeNode | null; reason: string | null; paymentStatus: string } {
  const payments = invoice.payments ?? [];
  const paid = payments.filter((payment) => payment.status === "paid" && (!invoice.id || !invoiceIdOf(payment) || invoiceIdOf(payment) === invoice.id));
  let chosen = paid[0] ?? null;
  if (paid.length > 1) {
    const matching = paid.filter((payment) => payment.amount_paid === invoice.amount_paid || payment.amount_paid === contributionCents);
    if (matching.length !== 1) return { charge: null, reason: "multiple_payments", paymentStatus: "paid" };
    chosen = matching[0];
  }
  if (chosen) {
    const charge = paymentCharge(chosen);
    if (!charge) return { charge: null, reason: "invoice_payment_not_loaded", paymentStatus: chosen.status ?? "paid" };
    if (charge.currency && charge.currency !== "usd") return { charge: null, reason: "currency_mismatch", paymentStatus: chosen.status ?? "paid" };
    return { charge, reason: null, paymentStatus: chosen.status ?? "paid" };
  }
  const legacyIntent = invoice.payment_intent && typeof invoice.payment_intent === "object" ? chargeNode(invoice.payment_intent.latest_charge) : null;
  const legacyCharge = chargeNode(invoice.charge) ?? legacyIntent;
  if (legacyCharge) {
    if (legacyCharge.currency && legacyCharge.currency !== "usd") return { charge: null, reason: "currency_mismatch", paymentStatus: invoice.status ?? "" };
    return { charge: legacyCharge, reason: null, paymentStatus: invoice.status ?? "" };
  }
  if (invoice.status === "void") return { charge: null, reason: "invoice_void", paymentStatus: "void" };
  if (invoice.status === "uncollectible") return { charge: null, reason: "payment_uncollectible", paymentStatus: "uncollectible" };
  if (invoice.status === "open" || invoice.status === "draft") return { charge: null, reason: "payment_not_completed", paymentStatus: invoice.status };
  if (invoice.status === "paid") return { charge: null, reason: "invoice_paid_without_charge", paymentStatus: "paid" };
  return { charge: null, reason: "charge_not_found", paymentStatus: invoice.status ?? "" };
}

export function resolveStripeGift(input: StripeGiftObjects): ResolvedStripeGift {
  const empty = fromCharge(null, null);
  const base = {
    lookup: input.lookup,
    ...empty,
    reasonOverride: null as string | null,
    testReference: Boolean(input.testReference),
    dateConflict: false,
    objectKind: "stripe",
    paymentStatus: "",
  };
  if (input.testReference || input.lookup === "not_found") {
    return { ...base, lookup: "not_found", testReference: Boolean(input.testReference), reasonOverride: input.testReference ? "stripe_test_reference" : "stripe_reference_not_found", objectKind: input.reference?.startsWith("cs_") ? "checkout_session" : "stripe" };
  }
  if (input.lookup === "unavailable") {
    return { ...base, reasonOverride: "stripe_unavailable" };
  }

  const session = input.session;
  const invoice = input.invoice;
  let charge: StripeChargeNode | null = null;
  let reason: string | null = null;
  let paymentStatus = "";
  let objectKind = "checkout_session";

  if (session) {
    objectKind = session.mode === "subscription" ? "subscription_checkout" : "checkout_session";
    paymentStatus = session.payment_status ?? session.status ?? "";
    if (session.currency && session.currency !== "usd") reason = "currency_mismatch";
    const sessionCharge = session.mode === "subscription"
      ? null
      : session.payment_intent && typeof session.payment_intent === "object"
        ? chargeNode(session.payment_intent.latest_charge)
        : null;
    if (sessionCharge && !reason) charge = sessionCharge;
    if (!charge && session.mode === "subscription" && !session.invoiceId && !invoice) reason = reason ?? "subscription_invoice_missing";
    if (!charge && session.payment_status && session.payment_status !== "paid" && !invoice) reason = reason ?? "payment_not_completed";
  }

  if (!charge && invoice && !reason) {
    objectKind = session?.mode === "subscription" ? "subscription_invoice" : "invoice";
    const chosen = chooseInvoiceCharge(invoice, input.contributionCents);
    charge = chosen.charge;
    reason = chosen.reason;
    paymentStatus = chosen.paymentStatus || paymentStatus;
  }

  const read = fromCharge(charge, input.payout ?? null);
  let dateConflict = false;
  const paidAt = invoice?.paidAt ?? charge?.created ?? null;
  if (read.chargeObserved && paidAt != null && daysApart(input.givenOn, denverDate(paidAt)) > 1) {
    dateConflict = true;
    reason = reason ?? "payment_date_differs";
  }
  if (read.disputeOpen) reason = "dispute_open";
  return {
    lookup: "ok",
    ...read,
    reasonOverride: reason,
    testReference: false,
    dateConflict,
    objectKind,
    paymentStatus,
  };
}
