"use client";

import Link from "next/link";

type SummaryCounts = {
  plans: number;
  approved: number;
  awaitingResponse: number;
  pendingFeedback: number;
};

export function VisionExecutiveOverview({
  owner,
  counts,
  activeView,
}: {
  owner: boolean;
  counts: SummaryCounts;
  activeView: "visions" | "feedback" | "accountability" | "reports";
}) {
  const links = [
    { href: "/leadership/vision", label: "Vision Library", sub: "Departmental plans and submissions" },
    { href: "/leadership/vision/workspaces", label: "Ministry Progress", sub: "Objectives, reports, support requests" },
    { href: "/leadership/vision/recordings", label: "Meeting Library", sub: "Imports, minutes, approvals, action release" },
    { href: "/leadership/vision?view=accountability", label: "Action Tracker", sub: "Assigned, overdue, completed commitments" },
    { href: "/leadership/vision/meeting?view=calendar", label: "Consolidated Calendar", sub: "Cross-ministry planning and conflict review" },
  ];

  return (
    <section className="vision-exec-shell" aria-label="Vision Center executive workspace">
      <div className="vision-exec-head">
        <p className="vision-exec-kicker">Vision Center Executive Workspace</p>
        <h2>Leadership operations and accountability</h2>
        <p>
          Premium ministry oversight for Year of Expansion. Preserve approvals, confidentiality, and execution quality
          across every department.
        </p>
      </div>

      <div className="vision-exec-metrics" aria-label="Executive summary metrics">
        <article>
          <span>Total plans</span>
          <strong>{counts.plans}</strong>
        </article>
        <article>
          <span>Approved</span>
          <strong>{counts.approved}</strong>
        </article>
        <article>
          <span>Awaiting responses</span>
          <strong>{counts.awaitingResponse}</strong>
        </article>
        {owner && (
          <article>
            <span>Pending suggestions</span>
            <strong>{counts.pendingFeedback}</strong>
          </article>
        )}
      </div>

      <nav className="vision-exec-links" aria-label="Vision Center navigation">
        {links.map((link) => (
          <Link key={link.href} href={link.href}>
            <span>{link.label}</span>
            <small>{link.sub}</small>
          </Link>
        ))}
      </nav>

      <p className="vision-exec-view">
        Current workspace:{" "}
        <strong>
          {activeView === "visions"
            ? "Vision Library"
            : activeView === "feedback"
              ? "Feedback Review"
              : activeView === "accountability"
                ? owner
                  ? "Executive Accountability"
                  : "My Responsibilities"
                : "Ministry Reports"}
        </strong>
      </p>
    </section>
  );
}

