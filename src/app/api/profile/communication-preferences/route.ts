import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { normalizePreferenceChoices, PREFERENCE_CHANNELS, PREFERENCE_PURPOSES } from "@/lib/communications/preferences";

async function actor() {
  return getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
}

export async function GET() {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const rows = await prisma.communicationPreference.findMany({ where: { userId: user.id } });
  return NextResponse.json({
    purposes: PREFERENCE_PURPOSES,
    channels: PREFERENCE_CHANNELS,
    choices: rows.map((row) => ({
      purpose: row.purpose,
      channel: row.channel,
      enabled: row.enabled && !row.withdrawnAt,
      source: row.consentSource,
      consentedAt: row.consentedAt,
      withdrawnAt: row.withdrawnAt,
    })),
  });
}

export async function POST(request: Request) {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const choices = normalizePreferenceChoices(body?.choices);
  if (!choices.length) return NextResponse.json({ error: "Choose a preference." }, { status: 400 });
  const now = new Date();
  for (const choice of choices) {
    const current = await prisma.communicationPreference.findUnique({
      where: { userId_purpose_channel: { userId: user.id, purpose: choice.purpose, channel: choice.channel } },
    });
    if (!choice.enabled && !current) continue;
    await prisma.communicationPreference.upsert({
      where: { userId_purpose_channel: { userId: user.id, purpose: choice.purpose, channel: choice.channel } },
      create: {
        userId: user.id,
        purpose: choice.purpose,
        channel: choice.channel,
        enabled: choice.enabled,
        consentSource: choice.enabled ? "profile" : null,
        consentedAt: choice.enabled ? now : null,
        withdrawnAt: choice.enabled ? null : now,
        scope: choice.purpose,
      },
      update: choice.enabled
        ? { enabled: true, consentSource: current?.consentSource ?? "profile", consentedAt: current?.consentedAt ?? now, withdrawnAt: null, scope: choice.purpose }
        : { enabled: false, withdrawnAt: now },
    });
  }
  return NextResponse.json({ saved: true, willSend: false });
}
