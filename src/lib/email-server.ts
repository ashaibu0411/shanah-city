export async function sendPasswordResetEmail(
  to: string,
  name: string,
  resetUrl: string,
) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = resendFromAddress();

  if (!apiKey || !from) {
    return { sent: false as const, reason: "not_configured" as const };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Reset your Shanah City password",
      html: `
        <p>Hi ${escapeHtml(name)},</p>
        <p>We received a request to reset your Shanah City password.</p>
        <p><a href="${resetUrl}">Reset your password</a></p>
        <p>This link expires in 1 hour. If you did not request this, you can ignore this email.</p>
      `,
    }),
  });

  if (!response.ok) {
    return { sent: false as const, reason: "send_failed" as const };
  }

  return { sent: true as const };
}

export async function sendGivingWeeklyReportEmail(input: {
  to: string;
  name: string;
  since: string;
  until: string;
  summary: { totalAmount: number; count: number };
  fundLines: string[];
  methodLines: string[];
  adminUrl: string;
  csv: string;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.GIVING_REPORT_FROM_EMAIL?.trim() ??
    process.env.RESEND_FROM_EMAIL?.trim();

  if (!apiKey || !from) {
    return { sent: false as const, reason: "not_configured" as const };
  }

  const total = input.summary.totalAmount.toLocaleString(undefined, {
    style: "currency",
    currency: "USD",
  });

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: `Shanah City giving report (${input.since} – ${input.until})`,
      html: `
        <p>Hi ${escapeHtml(input.name)},</p>
        <p>Weekly giving summary for <strong>${escapeHtml(input.since)}</strong> through <strong>${escapeHtml(input.until)}</strong> (Denver time):</p>
        <ul>
          <li><strong>${total}</strong> across ${input.summary.count} gift${input.summary.count === 1 ? "" : "s"}</li>
        </ul>
        ${
          input.fundLines.length
            ? `<p><strong>By fund</strong><br>${input.fundLines.map((line) => escapeHtml(line)).join("<br>")}</p>`
            : ""
        }
        ${
          input.methodLines.length
            ? `<p><strong>By method</strong><br>${input.methodLines.map((line) => escapeHtml(line)).join("<br>")}</p>`
            : ""
        }
        <p><a href="${input.adminUrl}">Open Admin → Giving</a></p>
        <p>The detailed CSV is attached for Excel or Google Sheets.</p>
      `,
      attachments: [
        {
          filename: `shanah-giving-${input.since}-to-${input.until}.csv`,
          content: Buffer.from(input.csv, "utf8").toString("base64"),
        },
      ],
    }),
  });

  if (!response.ok) {
    return { sent: false as const, reason: "send_failed" as const };
  }

  return { sent: true as const };
}

export async function sendGivingCustomThankYouEmail(input: {
  to: string;
  name: string;
  subject: string;
  message: string;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = givingEmailFromAddress();

  if (!apiKey || !from) {
    return { sent: false as const, reason: "not_configured" as const };
  }

  const html = input.message
    .split("\n")
    .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : "<br>"))
    .join("");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      html,
    }),
  });

  if (!response.ok) {
    return { sent: false as const, reason: "send_failed" as const };
  }

  return { sent: true as const };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resendFromAddress() {
  return (
    process.env.RESEND_FROM_EMAIL?.trim() ??
    process.env.PASSWORD_RESET_FROM_EMAIL?.trim()
  );
}

function givingEmailFromAddress() {
  return (
    process.env.GIVING_REPORT_FROM_EMAIL?.trim() ?? resendFromAddress()
  );
}

function formatGivingMoney(amount: number, currency = "USD") {
  return amount.toLocaleString(undefined, { style: "currency", currency });
}

function givingReceiptRows(
  records: Array<{
    givenOn: string;
    amount: number;
    currency?: string;
    fund: string;
    method: string;
  }>,
  labels: { fundLabel: (fund: string) => string; methodLabel: (method: string) => string },
) {
  return records
    .map(
      (record) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;">${escapeHtml(record.givenOn)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;">${escapeHtml(labels.fundLabel(record.fund))}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;">${escapeHtml(labels.methodLabel(record.method))}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;text-align:right;">${escapeHtml(formatGivingMoney(record.amount, record.currency))}</td>
        </tr>
      `,
    )
    .join("");
}

export async function sendGivingGuestReceiptEmail(input: {
  to: string;
  name: string;
  record: {
    givenOn: string;
    amount: number;
    currency?: string;
    fund: string;
    method: string;
  };
  fundLabel: (fund: string) => string;
  methodLabel: (method: string) => string;
  signUpUrl: string;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = givingEmailFromAddress();

  if (!apiKey || !from) {
    return { sent: false as const, reason: "not_configured" as const };
  }

  const amount = formatGivingMoney(input.record.amount, input.record.currency);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: "Thank you for your gift to Shanah City",
      html: `
        <p>Hi ${escapeHtml(input.name)},</p>
        <p>Thank you for your generous gift to Shanah City. Here is your receipt:</p>
        <table style="border-collapse:collapse;width:100%;max-width:520px;margin:16px 0;">
          <thead>
            <tr>
              <th style="padding:8px 12px;text-align:left;border-bottom:2px solid #ddd;">Date</th>
              <th style="padding:8px 12px;text-align:left;border-bottom:2px solid #ddd;">Fund</th>
              <th style="padding:8px 12px;text-align:left;border-bottom:2px solid #ddd;">Method</th>
              <th style="padding:8px 12px;text-align:right;border-bottom:2px solid #ddd;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${givingReceiptRows([input.record], input)}
          </tbody>
        </table>
        <p><strong>Total:</strong> ${escapeHtml(amount)}</p>
        <p>Create a free Shanah City account with this email to track your giving in the app: <a href="${input.signUpUrl}">Sign up</a></p>
        <p>We are grateful for your support and partnership in ministry!</p>
      `,
    }),
  });

  if (!response.ok) {
    return { sent: false as const, reason: "send_failed" as const };
  }

  return { sent: true as const };
}

export async function sendGivingGuestStatementEmail(input: {
  to: string;
  name: string;
  since?: string;
  until?: string;
  records: Array<{
    givenOn: string;
    amount: number;
    currency?: string;
    fund: string;
    method: string;
  }>;
  totalAmount: number;
  fundLabel: (fund: string) => string;
  methodLabel: (method: string) => string;
  signUpUrl: string;
  csv: string;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = givingEmailFromAddress();

  if (!apiKey || !from) {
    return { sent: false as const, reason: "not_configured" as const };
  }

  const rangeLabel =
    input.since && input.until
      ? `${input.since} through ${input.until}`
      : "your selected date range";
  const total = formatGivingMoney(input.totalAmount);
  const filenameSuffix =
    input.since && input.until ? `${input.since}-to-${input.until}` : "statement";

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: `Your Shanah City giving statement (${rangeLabel})`,
      html: `
        <p>Hi ${escapeHtml(input.name)},</p>
        <p>Here is your Shanah City giving statement for <strong>${escapeHtml(rangeLabel)}</strong>.</p>
        <p><strong>Total:</strong> ${escapeHtml(total)} across ${input.records.length} gift${input.records.length === 1 ? "" : "s"}</p>
        <table style="border-collapse:collapse;width:100%;max-width:520px;margin:16px 0;">
          <thead>
            <tr>
              <th style="padding:8px 12px;text-align:left;border-bottom:2px solid #ddd;">Date</th>
              <th style="padding:8px 12px;text-align:left;border-bottom:2px solid #ddd;">Fund</th>
              <th style="padding:8px 12px;text-align:left;border-bottom:2px solid #ddd;">Method</th>
              <th style="padding:8px 12px;text-align:right;border-bottom:2px solid #ddd;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${givingReceiptRows(input.records, input)}
          </tbody>
        </table>
        <p>Create a free Shanah City account with this email to view your giving history in the app: <a href="${input.signUpUrl}">Sign up</a></p>
        <p>Thank you for supporting Shanah City!</p>
      `,
      attachments: [
        {
          filename: `shanah-giving-${filenameSuffix}.csv`,
          content: Buffer.from(input.csv, "utf8").toString("base64"),
        },
      ],
    }),
  });

  if (!response.ok) {
    return { sent: false as const, reason: "send_failed" as const };
  }

  return { sent: true as const };
}

export async function sendCommsRequestUpdateEmail(input: {
  to: string;
  name: string;
  requestTitle: string;
  message: string;
  profileUrl: string;
  requestsUrl: string;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = resendFromAddress();

  if (!apiKey || !from) {
    return { sent: false as const, reason: "not_configured" as const };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: `Update on your comms request: ${input.requestTitle}`,
      html: `
        <p>Hi ${escapeHtml(input.name)},</p>
        <p>${escapeHtml(input.message)}</p>
        <p><a href="${input.requestsUrl}">View your comms requests</a> · <a href="${input.profileUrl}">Open your profile</a></p>
      `,
    }),
  });

  if (!response.ok) {
    return { sent: false as const, reason: "send_failed" as const };
  }

  return { sent: true as const };
}

export type ResendTrackedResult =
  | { sent: true; id: string | null }
  | { sent: false; reason: "not_configured" | "send_failed"; detail?: string };

async function sendResendTrackedEmail(input: {
  to: string[];
  subject: string;
  html: string;
  replyTo?: string;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = resendFromAddress();

  if (!apiKey || !from) {
    return { sent: false as const, reason: "not_configured" as const };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      ...(input.replyTo ? { reply_to: input.replyTo } : {}),
    }),
  });

  let id: string | null = null;
  let errorDetail: string | undefined;

  try {
    const payload = (await response.json()) as { id?: string; message?: string };
    if (response.ok) {
      id = payload.id?.trim() || null;
    } else {
      errorDetail = (payload.message ?? JSON.stringify(payload)).slice(0, 480);
    }
  } catch {
    if (!response.ok) {
      errorDetail = `HTTP ${response.status}`;
    }
  }

  if (!response.ok) {
    return { sent: false as const, reason: "send_failed" as const, detail: errorDetail };
  }

  return { sent: true as const, id };
}

export async function sendWebsiteInquiryAdminEmail(input: {
  adminTo: string;
  inquiryId: string;
  fullName: string;
  organization?: string;
  email: string;
  phone?: string;
  subject: string;
  categoryLabel: string;
  message: string;
  adminUrl: string;
}): Promise<ResendTrackedResult> {
  const orgLine = input.organization
    ? `<p><strong>Organization:</strong> ${escapeHtml(input.organization)}</p>`
    : "";
  const phoneLine = input.phone
    ? `<p><strong>Phone:</strong> ${escapeHtml(input.phone)}</p>`
    : "";

  return sendResendTrackedEmail({
    to: [input.adminTo],
    subject: `[Website] ${input.subject}`,
    replyTo: input.email,
    html: `
      <p>A new inquiry arrived through shanahcity.org/contact.</p>
      <p><strong>Name:</strong> ${escapeHtml(input.fullName)}</p>
      ${orgLine}
      <p><strong>Email:</strong> ${escapeHtml(input.email)}</p>
      ${phoneLine}
      <p><strong>Category:</strong> ${escapeHtml(input.categoryLabel)}</p>
      <p><strong>Subject:</strong> ${escapeHtml(input.subject)}</p>
      <p><strong>Message</strong></p>
      <p style="white-space:pre-wrap">${escapeHtml(input.message)}</p>
      <p><a href="${escapeHtml(input.adminUrl)}">Open in Website Inquiries</a></p>
      <p style="color:#666;font-size:12px">Reference: ${escapeHtml(input.inquiryId)}</p>
    `,
  });
}

export async function sendWebsiteInquiryAcknowledgmentEmail(input: {
  to: string;
  name: string;
  subject: string;
}): Promise<ResendTrackedResult> {
  return sendResendTrackedEmail({
    to: [input.to],
    subject: "We received your message — Shanah City Church",
    html: `
      <p>Hi ${escapeHtml(input.name)},</p>
      <p>Thank you for contacting Shanah City Church. We received your message regarding <strong>${escapeHtml(input.subject)}</strong>.</p>
      <p>Someone from our church team will review it and respond as soon as possible.</p>
      <p>Blessings,<br/>Shanah City Church</p>
    `,
  });
}

export async function sendWebsiteInquiryReplyEmail(input: {
  to: string;
  name: string;
  subject: string;
  body: string;
}): Promise<ResendTrackedResult> {
  return sendResendTrackedEmail({
    to: [input.to],
    subject: `Re: ${input.subject}`,
    html: `
      <p>Hi ${escapeHtml(input.name)},</p>
      <p style="white-space:pre-wrap">${escapeHtml(input.body)}</p>
      <p>Blessings,<br/>Shanah City Church</p>
    `,
  });
}

export async function sendGuestConnectAdminEmail(input: {
  adminTo: string;
  guestId: string;
  name: string;
  email: string;
  phone?: string;
  visitDate?: string;
  serviceTimeLabel?: string;
  isFirstVisit: boolean;
  submittedAtLabel: string;
  guestUrl: string;
}): Promise<ResendTrackedResult> {
  const phoneLine = input.phone
    ? `<p><strong>Phone:</strong> ${escapeHtml(input.phone)}</p>`
    : "";
  const visitLine = input.visitDate
    ? `<p><strong>Planned visit:</strong> ${escapeHtml(input.visitDate)}${input.serviceTimeLabel ? ` · ${escapeHtml(input.serviceTimeLabel)}` : ""}</p>`
    : input.serviceTimeLabel
      ? `<p><strong>Service time:</strong> ${escapeHtml(input.serviceTimeLabel)}</p>`
      : "";

  return sendResendTrackedEmail({
    to: [input.adminTo],
    subject: `[Guest Connect] ${input.name}`,
    html: `
      <p>A new guest connect form was submitted on the public website.</p>
      <p><strong>Name:</strong> ${escapeHtml(input.name)}</p>
      <p><strong>Email:</strong> <a href="mailto:${escapeHtml(input.email)}">${escapeHtml(input.email)}</a></p>
      ${phoneLine}
      ${visitLine}
      <p><strong>Visit type:</strong> ${input.isFirstVisit ? "First visit" : "Returning guest"}</p>
      <p><strong>Submitted:</strong> ${escapeHtml(input.submittedAtLabel)}</p>
      <p>Open the full record (notes and pastoral flags stay in the secure dashboard):</p>
      <p><a href="${escapeHtml(input.guestUrl)}">View in Follow-Up guest queue</a></p>
      <p style="color:#666;font-size:12px">Reference: ${escapeHtml(input.guestId)}</p>
    `,
  });
}

export async function sendGuestConnectAcknowledgmentEmail(input: {
  to: string;
  name: string;
}): Promise<ResendTrackedResult> {
  return sendResendTrackedEmail({
    to: [input.to],
    subject: "Thanks for connecting with Shanah City Church",
    html: `
      <p>Hi ${escapeHtml(input.name)},</p>
      <p>Thank you for sharing your contact details with Shanah City Church. Our welcome and follow-up team received your submission.</p>
      <p>We look forward to meeting you and will be in touch soon.</p>
      <p>Blessings,<br/>Shanah City Church</p>
    `,
  });
}

export async function sendKidsArrivalAdminEmail(input: {
  adminTo: string;
  arrivalId: string;
  reference: string;
  guardianName: string;
  staffUrl: string;
}): Promise<ResendTrackedResult> {
  return sendResendTrackedEmail({
    to: [input.adminTo],
    subject: `[Kids] Express arrival ${input.reference}`,
    html: `
      <p>A family submitted an express Kids Ministry arrival request.</p>
      <p><strong>Reference:</strong> ${escapeHtml(input.reference)}</p>
      <p><strong>Guardian:</strong> ${escapeHtml(input.guardianName)}</p>
      <p><a href="${escapeHtml(input.staffUrl)}">Open check-in tools</a> (sign-in required for full details).</p>
      <p style="color:#666;font-size:12px">Arrival ID: ${escapeHtml(input.arrivalId)}</p>
    `,
  });
}

export async function sendMiracleWallAdminEmail(input: {
  adminTo: string;
  requestId: string;
  visibilityLabel: string;
  submitterName: string;
  submitterEmail?: string;
  bodyPreview: string;
  adminUrl: string;
}): Promise<ResendTrackedResult> {
  const emailLine = input.submitterEmail
    ? `<p><strong>Email:</strong> ${escapeHtml(input.submitterEmail)}</p>`
    : "";
  return sendResendTrackedEmail({
    to: [input.adminTo],
    subject: "[Miracle Wall] New prayer request",
    replyTo: input.submitterEmail,
    html: `
      <p>A new Miracle Wall prayer request is awaiting review.</p>
      <p><strong>Sharing:</strong> ${escapeHtml(input.visibilityLabel)}</p>
      <p><strong>Name:</strong> ${escapeHtml(input.submitterName)}</p>
      ${emailLine}
      <p><strong>Request</strong></p>
      <p style="white-space:pre-wrap">${escapeHtml(input.bodyPreview)}</p>
      <p><a href="${escapeHtml(input.adminUrl)}">Open Prayer Warriors dashboard</a></p>
      <p style="color:#666;font-size:12px">Reference: ${escapeHtml(input.requestId)}</p>
    `,
  });
}

export async function sendMiracleWallAcknowledgmentEmail(input: {
  to: string;
  name: string;
}): Promise<ResendTrackedResult> {
  return sendResendTrackedEmail({
    to: [input.to],
    subject: "We received your prayer request — Shanah City Church",
    html: `
      <p>Hi ${escapeHtml(input.name)},</p>
      <p>Thank you for sharing your prayer request with Shanah City Church. Our Prayer Warriors will review it soon.</p>
      <p>If you submitted with an account, you can track status under My Prayers in the app.</p>
      <p>Blessings,<br/>Shanah City Church</p>
    `,
  });
}
