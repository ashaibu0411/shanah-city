import Link from "next/link";

type VisionLeadershipSection = "overview" | "workspaces" | "meetings" | "calendar" | "reports";

type LeadershipMetrics = {
  ministries?: number;
  overdue?: number;
  pendingApprovals?: number;
  openActions?: number;
};

const sections: Array<{ id: VisionLeadershipSection; href: string; label: string }> = [
  { id: "overview", href: "/leadership/vision", label: "Overview" },
  { id: "workspaces", href: "/leadership/vision/workspaces", label: "Departments" },
  { id: "meetings", href: "/leadership/vision/recordings", label: "Meeting Library" },
  { id: "calendar", href: "/leadership/vision/meeting?view=calendar", label: "Calendar" },
  { id: "reports", href: "/leadership/vision?view=reports", label: "Reports" },
];

function metricItems(metrics: LeadershipMetrics) {
  return [
    { key: "ministries", label: "Ministries", value: metrics.ministries },
    { key: "overdue", label: "Overdue assignments", value: metrics.overdue },
    { key: "pending", label: "Pending approvals", value: metrics.pendingApprovals },
    { key: "actions", label: "Open actions", value: metrics.openActions },
  ].filter((item) => typeof item.value === "number");
}

export function VisionLeadershipNav({
  active,
  metrics = {},
}: {
  active: VisionLeadershipSection;
  metrics?: LeadershipMetrics;
}) {
  const items = metricItems(metrics);
  return (
    <section className="rounded-xl border border-slate-200 bg-[#f7f3ea] p-3 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
        Leadership Navigation
      </p>
      <nav className="mt-2 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" aria-label="Vision Center leadership navigation">
        {sections.map((section) => (
          <Link
            key={section.id}
            href={section.href}
            aria-current={active === section.id ? "page" : undefined}
            className={
              "min-h-11 rounded-lg border px-3 py-2 text-center text-sm font-semibold " +
              (active === section.id
                ? "border-[#10264a] bg-[#10264a] text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                : "border-slate-300 bg-white text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100")
            }
          >
            {section.label}
          </Link>
        ))}
      </nav>
      {items.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Executive workspace metrics">
          {items.map((item) => (
            <article key={item.key} className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-600 dark:bg-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-300">{item.label}</p>
              <p className="text-lg font-bold">{item.value}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
