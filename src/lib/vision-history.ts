export type VisionHistoryAudit = {
  id: string;
  actorId: string;
  action: string;
  detail?: string | null;
  createdAt: string;
};

export type VisionHistoryComment = {
  id: string;
  authorName: string;
  body: string;
  decision?: string;
  decisionNote?: string | null;
  decidedAt?: string | null;
  decidedById?: string | null;
};

export type VisionHistoryPerson = { id: string; name: string };

export type VisionHistoryEntry = {
  id: string;
  kind: "pastoral" | "notification";
  title: string;
  when: string;
  lines: string[];
  suggestionId?: string;
  href?: string;
  linkLabel?: string;
};

export type VisionDiagnosticsEntry = {
  id: string;
  when: string;
  summary: string;
};

const IDENTIFIER = /^(?:c[a-z0-9]{20,}|user[_-][a-z0-9_-]{6,}|[a-z0-9]{24,})$/i;
const TECHNICAL = /vision-feedback:|vision-deadline:|vision-submission:|dedupe|"key"\s*:|"userId"\s*:/i;

export function formatVisionHistoryWhen(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatDay(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function personName(id: string | null | undefined, people: VisionHistoryPerson[]) {
  if (!id) return "";
  return people.find(person => person.id === id)?.name?.trim() || "";
}

function readableText(value: unknown) {
  if (typeof value !== "string") return "";
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length > 2000) return "";
  if (IDENTIFIER.test(text) || TECHNICAL.test(text) || text.startsWith("{") || text.startsWith("[")) return "";
  return text;
}

function parseRecord(detail?: string | null) {
  if (!detail || !detail.trim().startsWith("{")) return null;
  try {
    const parsed = JSON.parse(detail) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function numberValue(record: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const value = Number(record[key]);
    if (Number.isFinite(value) && value > 0) return value;
  }
  return 0;
}

function reminderLabel(slot: string) {
  if (slot === "initial") return "Deadline reminder";
  if (slot === "2026-12-05-0900-mst") return "Saturday reminder";
  if (slot === "2026-12-06-0800-mst") return "Sunday reminder";
  if (slot.startsWith("manual:")) return "Manual reminder";
  return "Review reminder";
}

function deliveryLines(record: Record<string, unknown>) {
  const recipients = numberValue(record, "eligible", "targeted", "sentInbox");
  const accepted = numberValue(record, "deliveredUsers", "acceptedByPushProviders");
  const failed = numberValue(record, "failedUsers");
  const noDevice = numberValue(record, "skippedNoDeviceUsers");
  const notificationsOff = numberValue(record, "skippedPrefUsers");
  const lines = [
    recipients === 1 ? "Sent to 1 reviewer." : `Sent to ${recipients} reviewers.`,
  ];
  if (record.configured === false) {
    lines.push("Push delivery is not configured.");
  } else if (accepted > 0) {
    lines.push(accepted === 1 ? "Push accepted for 1 reviewer." : `Push accepted for ${accepted} reviewers.`);
  } else if (recipients > 0) {
    lines.push("Push was not accepted.");
  }
  if (failed > 0) lines.push(failed === 1 ? "1 delivery failed." : `${failed} deliveries failed.`);
  else lines.push("No failures reported.");
  if (noDevice > 0) lines.push(noDevice === 1 ? "1 reviewer has no registered device." : `${noDevice} reviewers have no registered device.`);
  if (notificationsOff > 0) lines.push(notificationsOff === 1 ? "1 reviewer has notifications turned off." : `${notificationsOff} reviewers have notifications turned off.`);
  return lines;
}

function safeVisionHref(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/leadership/vision/")) return "";
  if (value.includes("://") || TECHNICAL.test(value)) return "";
  return value;
}

function feedbackName(record: Record<string, unknown>) {
  const body = readableText(record.body);
  const match = /^(.*?) submitted feedback on /.exec(body);
  return match?.[1]?.trim() || "A reviewer";
}

function suggestionEntry(audit: VisionHistoryAudit, comments: VisionHistoryComment[], people: VisionHistoryPerson[], title: string): VisionHistoryEntry {
  const comment = comments.find(item => item.id === audit.detail);
  const pastor = personName(comment?.decidedById, people) || personName(audit.actorId, people) || "Pastoral leadership";
  const when = formatVisionHistoryWhen(comment?.decidedAt || audit.createdAt);
  const lines = [
    comment ? `From ${comment.authorName}` : "The original suggestion is no longer in the loaded history.",
    `Approved by ${pastor}`,
  ];
  if (comment?.body) lines.push(comment.body);
  const note = readableText(comment?.decisionNote);
  if (note) lines.push(`Note: ${note}`);
  return {
    id: audit.id,
    kind: "pastoral",
    title,
    when,
    lines,
    suggestionId: comment?.id,
    linkLabel: comment ? "View suggestion" : undefined,
  };
}

export function buildVisionHistory(input: {
  audits: VisionHistoryAudit[];
  comments: VisionHistoryComment[];
  people: VisionHistoryPerson[];
}) {
  const pastoral: VisionHistoryEntry[] = [];
  const notifications: VisionHistoryEntry[] = [];
  const diagnostics: VisionDiagnosticsEntry[] = [];
  const feedbackSeen = new Set<string>();

  const ordered = [...input.audits].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  for (const audit of ordered) {
    const when = formatVisionHistoryWhen(audit.createdAt);
    const name = personName(audit.actorId, input.people);
    const pastor = name || "Pastoral leadership";
    const reviewer = name || "A reviewer";
    const record = parseRecord(audit.detail);

    if (audit.action === "vision-review-reminder" || audit.action === "pastoral-notification-resent") {
      const lines = record ? deliveryLines(record) : ["A reminder was sent."];
      notifications.push({
        id: audit.id,
        kind: "notification",
        title: audit.action === "pastoral-notification-resent" ? "Earlier reminder" : reminderLabel(String(record?.slot || "")),
        when,
        lines,
      });
      diagnostics.push({
        id: audit.id,
        when,
        summary: lines.join(" "),
      });
      continue;
    }

    if (audit.action === "vision-feedback-push") {
      const href = safeVisionHref(record?.href);
      const group = href || audit.id;
      const reviewer = record ? feedbackName(record) : "A reviewer";
      const outcome = String(record?.outcome || "");
      const summary = outcome === "inbox-only"
        ? `Earlier feedback from ${reviewer} was added to the inbox.`
        : outcome === "no_device"
          ? `Feedback from ${reviewer} is in the inbox. No device is registered for push.`
          : outcome === "preference"
            ? `Feedback from ${reviewer} is in the inbox. Push notifications are turned off.`
            : outcome === "retry" || outcome === "unconfigured"
              ? `Feedback from ${reviewer} is in the inbox. Push delivery did not succeed.`
              : `Feedback from ${reviewer} was recorded.`;
      diagnostics.push({ id: audit.id, when, summary });
      if (feedbackSeen.has(group)) continue;
      feedbackSeen.add(group);
      notifications.push({
        id: audit.id,
        kind: "notification",
        title: "Feedback notification",
        when,
        lines: [summary],
        href: href || undefined,
        linkLabel: href ? "View feedback" : undefined,
      });
      continue;
    }

    if (audit.action === "idea-accepted") {
      pastoral.push(suggestionEntry(audit, input.comments, input.people, "Suggestion accepted"));
      continue;
    }
    if (audit.action === "idea-declined" || audit.action === "idea-deferred") {
      const entry = suggestionEntry(
        audit,
        input.comments,
        input.people,
        audit.action === "idea-declined" ? "Suggestion declined" : "Suggestion deferred",
      );
      entry.lines[1] = entry.lines[1].replace("Approved by", audit.action === "idea-declined" ? "Declined by" : "Deferred by");
      pastoral.push(entry);
      continue;
    }
    if (audit.action === "approve") {
      const note = readableText(audit.detail);
      pastoral.push({ id: audit.id, kind: "pastoral", title: "Vision approved", when, lines: [note ? `${pastor} approved this vision. ${note}` : `${pastor} approved this vision.`] });
      continue;
    }
    if (audit.action === "request-revision") {
      const note = readableText(audit.detail);
      pastoral.push({ id: audit.id, kind: "pastoral", title: "Revision requested", when, lines: [note ? `${pastor} requested a revision. ${note}` : `${pastor} requested a revision.`] });
      continue;
    }
    if (audit.action === "revised") {
      const version = /^\d+$/.test(audit.detail || "") ? ` Version ${audit.detail}.` : "";
      pastoral.push({ id: audit.id, kind: "pastoral", title: "Vision revised", when, lines: [`${pastor} saved a new revision.${version}`] });
      continue;
    }
    if (audit.action === "review-deadline-updated" && record) {
      const day = formatDay(String(record.deadline || ""));
      const count = numberValue(record, "count");
      pastoral.push({
        id: audit.id,
        kind: "pastoral",
        title: "Review deadline updated",
        when,
        lines: [day ? `Deadline set to ${day}${count ? ` for ${count} reviewers` : ""}.` : "The review deadline was updated."],
      });
      continue;
    }
    if (audit.action === "comment") {
      const kind = audit.detail === "idea" ? "a suggestion" : audit.detail === "question" ? "a question" : "feedback";
      pastoral.push({ id: audit.id, kind: "pastoral", title: "Feedback submitted", when, lines: [`${reviewer} submitted ${kind}.`] });
      continue;
    }
    if (audit.action === "submit") {
      pastoral.push({ id: audit.id, kind: "pastoral", title: "Review submitted", when, lines: [`${reviewer} submitted a review.`] });
      continue;
    }
    if (audit.action === "acknowledge") {
      pastoral.push({ id: audit.id, kind: "pastoral", title: "Vision read", when, lines: [`${reviewer} confirmed they read the vision.`] });
      continue;
    }
    if (audit.action === "assigned" || audit.action === "implementation-leader-assigned" || audit.action === "pastoral-review-invited") {
      const invited = personName(audit.detail, input.people);
      pastoral.push({
        id: audit.id,
        kind: "pastoral",
        title: audit.action === "implementation-leader-assigned" ? "Implementation leader assigned" : "Reviewer invited",
        when,
        lines: [invited ? `${invited} was invited.` : "A reviewer was invited."],
      });
      continue;
    }
    if (audit.action === "created" || audit.action === "initialized-working-draft") {
      pastoral.push({ id: audit.id, kind: "pastoral", title: "Draft prepared", when, lines: [`${pastor} prepared this working draft.`] });
      continue;
    }
    if (audit.action === "save-response") {
      diagnostics.push({ id: audit.id, when, summary: "A review draft was saved." });
      continue;
    }
    pastoral.push({ id: audit.id, kind: "pastoral", title: "Leadership update", when, lines: ["A leadership update was recorded."] });
  }

  return { pastoral, notifications, diagnostics };
}
