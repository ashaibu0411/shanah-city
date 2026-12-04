import { Suspense } from "react";
import { MarriageModuleExperience } from "@/components/marriage/MarriageModuleExperience";
import { marriagePremium } from "@/components/marriage/marriage-counseling-premium";

export default async function MarriageModulePage({
  params,
}: {
  params: Promise<{ moduleId: string }>;
}) {
  const { moduleId } = await params;
  return (
    <div className="reading-page form-page pb-28 pt-2 text-night-900 dark:text-sand-100">
      <div>
        <Suspense fallback={<p className={marriagePremium.cardMuted}>Loading module…</p>}>
          <MarriageModuleExperience moduleId={moduleId} />
        </Suspense>
      </div>
    </div>
  );
}
