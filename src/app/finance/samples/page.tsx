import { notFound } from "next/navigation";
import { FinanceWorkspace } from "@/components/finance-team/FinanceWorkspace";

const SECTIONS = ["", "record", "count", "sheets", "pending", "reconciliation", "service-counts/reconciliation", "donors", "thanks", "reports", "statements", "settings"];

export default function FinanceSamplesPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <div className="space-y-12">
      {SECTIONS.map((section) => (
        <section key={section || "dashboard"} id={section || "dashboard"} className="border-t border-night-900/10 pt-6 dark:border-white/10">
          <FinanceWorkspace sample section={section} />
        </section>
      ))}
    </div>
  );
}
