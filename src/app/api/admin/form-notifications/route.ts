import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { listFormNotificationDeliveries } from "@/lib/form-notification-dispatch-server";
import {
  listFormNotificationRules,
  updateFormNotificationRule,
} from "@/lib/form-notification-rules-server";
import { isFormNotificationType } from "@/lib/form-notification-types";

export async function GET(request: Request) {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user || !(await canManageAsAdmin(user))) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const url = new URL(request.url);
  const formType = url.searchParams.get("formType")?.trim() ?? "";
  const submissionId = url.searchParams.get("submissionId")?.trim() ?? "";

  const rules = await listFormNotificationRules();
  const deliveries =
    formType && submissionId
      ? await listFormNotificationDeliveries(formType, submissionId)
      : [];

  return NextResponse.json({ rules, deliveries });
}

export async function PATCH(request: Request) {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user || !(await canManageAsAdmin(user))) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const formType = String(body?.formType ?? "").trim();
  if (!isFormNotificationType(formType)) {
    return NextResponse.json({ error: "Invalid form type." }, { status: 400 });
  }

  const rule = await updateFormNotificationRule(
    formType,
    {
      ...(body.emailEnabled !== undefined ? { emailEnabled: Boolean(body.emailEnabled) } : {}),
      ...(body.pushEnabled !== undefined ? { pushEnabled: Boolean(body.pushEnabled) } : {}),
      ...(body.inboxEnabled !== undefined ? { inboxEnabled: Boolean(body.inboxEnabled) } : {}),
      ...(body.submitterAckEnabled !== undefined
        ? { submitterAckEnabled: Boolean(body.submitterAckEnabled) }
        : {}),
      ...(Array.isArray(body.recipientGroupIds)
        ? { recipientGroupIds: body.recipientGroupIds.map(String) }
        : {}),
      ...(Array.isArray(body.extraAdminEmails)
        ? { extraAdminEmails: body.extraAdminEmails.map(String) }
        : {}),
      ...(body.unattendedReminderHours !== undefined
        ? {
            unattendedReminderHours:
              body.unattendedReminderHours === null
                ? null
                : Number(body.unattendedReminderHours),
          }
        : {}),
    },
    { id: user.id, name: user.name },
  );

  return NextResponse.json({ rule });
}