import { dispatchFormSubmissionNotifications } from "@/lib/form-notification-dispatch-server";
import { sendKidsArrivalAdminEmail } from "@/lib/email-server";

function appBaseUrl() {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://shanah-city.vercel.app";
}

export async function deliverKidsArrivalNotifications(arrival: {
  id: string;
  guardianName: string;
  reference: string;
}) {
  const deepLinkPath = "/check-in";
  const staffUrl = `${appBaseUrl()}${deepLinkPath}`;

  return dispatchFormSubmissionNotifications({
    formType: "kids_arrival",
    submissionId: arrival.id,
    deepLinkPath,
    pushTitle: "Kids express arrival",
    pushBody: `Reference ${arrival.reference}. Sign in for full family details.`,
    sendAdminEmail: (adminTo) =>
      sendKidsArrivalAdminEmail({
        adminTo,
        arrivalId: arrival.id,
        reference: arrival.reference,
        guardianName: arrival.guardianName,
        staffUrl,
      }),
  });
}