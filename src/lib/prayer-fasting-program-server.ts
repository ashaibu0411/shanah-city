import { canManageAsAdmin } from "@/lib/admin-access-server";
import type { PublicMember } from "@/lib/auth-types";
import { prisma } from "@/lib/db";
import {
  EMPTY_PRAYER_FASTING_CONTROL,
  PRAYER_FASTING_PROGRAMS,
  applyPrayerFastingProgramAction,
  effectiveProgramEndDate,
  prayerFastingProgramAllowsNotifications,
  prayerFastingProgramAllowsPromos,
  prayerFastingProgramById,
  resolvePrayerFastingProgramStatus,
  type PrayerFastingProgramAction,
  type PrayerFastingProgramControl,
  type PrayerFastingProgramDef,
} from "@/lib/prayer-fasting-programs";
import { useDatabase } from "@/lib/use-database";

const memory = new Map<string, PrayerFastingProgramControl>();

function parseControl(raw: string | null | undefined): PrayerFastingProgramControl {
  if (!raw) return EMPTY_PRAYER_FASTING_CONTROL;
  try {
    const value = JSON.parse(raw) as Partial<PrayerFastingProgramControl>;
    return {
      archivedAt: typeof value.archivedAt === "string" ? value.archivedAt : null,
      restoredAt: typeof value.restoredAt === "string" ? value.restoredAt : null,
      extendedEndDate: typeof value.extendedEndDate === "string" ? value.extendedEndDate : null,
      updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : null,
      updatedBy: typeof value.updatedBy === "string" ? value.updatedBy : null,
    };
  } catch {
    return EMPTY_PRAYER_FASTING_CONTROL;
  }
}

export async function loadPrayerFastingProgramControl(programId: string) {
  if (!useDatabase()) {
    return memory.get(programId) ?? EMPTY_PRAYER_FASTING_CONTROL;
  }
  try {
    const row = await prisma.prayerFastingProgramControl.findUnique({ where: { id: programId } });
    return parseControl(row?.stateJson);
  } catch {
    return EMPTY_PRAYER_FASTING_CONTROL;
  }
}

export async function savePrayerFastingProgramControl(
  programId: string,
  control: PrayerFastingProgramControl,
  userId: string,
) {
  const next = { ...control, updatedBy: userId, updatedAt: control.updatedAt ?? new Date().toISOString() };
  if (!useDatabase()) {
    memory.set(programId, next);
    return next;
  }
  await prisma.prayerFastingProgramControl.upsert({
    where: { id: programId },
    create: { id: programId, stateJson: JSON.stringify(next), updatedBy: userId },
    update: { stateJson: JSON.stringify(next), updatedBy: userId },
  });
  return next;
}

export type PrayerFastingProgramView = PrayerFastingProgramDef & {
  status: ReturnType<typeof resolvePrayerFastingProgramStatus>;
  effectiveEndDate: string;
  allowsPromos: boolean;
  allowsNotifications: boolean;
  control: PrayerFastingProgramControl;
};

export async function listPrayerFastingProgramViews(reference = new Date()): Promise<PrayerFastingProgramView[]> {
  const views: PrayerFastingProgramView[] = [];
  for (const program of PRAYER_FASTING_PROGRAMS) {
    const control = await loadPrayerFastingProgramControl(program.id);
    views.push({
      ...program,
      status: resolvePrayerFastingProgramStatus(program, control, reference),
      effectiveEndDate: effectiveProgramEndDate(program, control),
      allowsPromos: prayerFastingProgramAllowsPromos(program, control, reference),
      allowsNotifications: prayerFastingProgramAllowsNotifications(program, control, reference),
      control,
    });
  }
  return views;
}

export async function getPrayerFastingProgramView(programId: string, reference = new Date()) {
  const program = prayerFastingProgramById(programId);
  if (!program) return null;
  const control = await loadPrayerFastingProgramControl(programId);
  return {
    ...program,
    status: resolvePrayerFastingProgramStatus(program, control, reference),
    effectiveEndDate: effectiveProgramEndDate(program, control),
    allowsPromos: prayerFastingProgramAllowsPromos(program, control, reference),
    allowsNotifications: prayerFastingProgramAllowsNotifications(program, control, reference),
    control,
  } satisfies PrayerFastingProgramView;
}

export async function listHomePrayerFastingPromos(reference = new Date()) {
  const views = await listPrayerFastingProgramViews(reference);
  return views.filter((view) => view.allowsPromos);
}

export async function listArchivedPrayerFastingPrograms(reference = new Date()) {
  const views = await listPrayerFastingProgramViews(reference);
  return views.filter((view) => view.status === "archived");
}

export async function listActiveOrUpcomingPrayerFastingPrograms(reference = new Date()) {
  const views = await listPrayerFastingProgramViews(reference);
  return views.filter((view) => view.status === "active" || view.status === "upcoming");
}

export async function programNotificationsAllowed(programId: string, reference = new Date()) {
  const view = await getPrayerFastingProgramView(programId, reference);
  return Boolean(view?.allowsNotifications);
}

export async function mutatePrayerFastingProgram(
  programId: string,
  action: PrayerFastingProgramAction,
  actor: PublicMember,
) {
  if (!(await canManageAsAdmin(actor))) {
    throw new Error("Administrator access required.");
  }
  const program = prayerFastingProgramById(programId);
  if (!program) throw new Error("Program not found.");
  const control = await loadPrayerFastingProgramControl(programId);
  if (action.type === "extend") {
    if (action.endDate < program.endDate) {
      throw new Error("Extended end date must be on or after the original conclusion.");
    }
  }
  const next = applyPrayerFastingProgramAction(new Date(), control, action, actor.id);
  await savePrayerFastingProgramControl(programId, next, actor.id);
  return getPrayerFastingProgramView(programId);
}
