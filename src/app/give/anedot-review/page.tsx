import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { editorialPremium } from "@/components/app/editorial-premium";
import { GiveOnlineSection } from "@/components/give/GiveOnlineSection";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { ANEDOT_CALLBACK_URL } from "@/lib/anedot-pages";

export const dynamic = "force-dynamic";

export default async function AnedotPastorReviewPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) redirect("/sign-in?next=/give/anedot-review");
  if (!(await isSeniorPastorUser(user.id))) {
    return (
      <div className="give-page-premium pb-8">
        <header className={editorialPremium.pageHeader}>
          <h1 className={editorialPremium.pageTitle}>Giving review</h1>
        </header>
        <p className={`${editorialPremium.leadCard} mt-5`}>This review is only for the Senior Pastor.</p>
      </div>
    );
  }

  return (
    <div className="give-page-premium pb-8">
      <header className={`${editorialPremium.pageHeader} mb-5`}>
        <h1 className={editorialPremium.pageTitle}>Anedot review</h1>
        <p className={editorialPremium.pageDescription}>
          Public Anedot giving is off. A completed payment is a real contribution. Refreshing the return page does not record it again. Tithes and offerings stay separate. Building Fund stays on its own page. Covenant Partner gifts count as tithe toward the monthly commitment.
        </p>
      </header>
      <GiveOnlineSection authorization="pastor-review" />
      <p className="max-w-2xl text-sm leading-relaxed text-night-600 dark:text-sand-300">
        Each Anedot page should send donors back to <span className="font-semibold">{ANEDOT_CALLBACK_URL}</span>. The supported donation token is donation_ids. If that value comes back blank, stay signed in on the return page. The gift appears there after the payment itself is verified.
      </p>
    </div>
  );
}
