import type { PublicMember } from "@/lib/auth-types";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import {
  MARRIAGE_GOAL_CATEGORIES,
  type MarriageGoalCategory,
  type MarriageGoalMilestone,
} from "@/lib/couple-marriage-goal-types";
import { goalSharesFor, saveGoalShareFor } from "@/lib/couple-shared-life-server";
import { useDatabase } from "@/lib/use-database";
import * as coupleMarriageGoalDb from "@/lib/stores/couple-marriage-goal-db";
import * as coupleMarriageGoalJson from "@/lib/stores/couple-marriage-goal-json";

const store = () => (useDatabase() ? coupleMarriageGoalDb : coupleMarriageGoalJson);

function parseCategory(value: unknown): MarriageGoalCategory {
  const raw = String(value ?? "spiritual");
  const allowed = new Set(MARRIAGE_GOAL_CATEGORIES.map((c) => c.id));
  return allowed.has(raw as MarriageGoalCategory) ? (raw as MarriageGoalCategory) : "spiritual";
}

function progressFromMilestones(milestones: MarriageGoalMilestone[]) {
  if (!milestones.length) return 0;
  const done = milestones.filter((m) => m.done).length;
  return Math.round((done / milestones.length) * 100);
}

function parseMilestones(value: unknown): MarriageGoalMilestone[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.map((item, index) => {
    const row = item as Record<string, unknown>;
    return {
      id: String(row.id ?? `ms-${index}-${Date.now()}`),
      title: String(row.title ?? "").trim(),
      done: Boolean(row.done),
    };
  }).filter((m) => m.title);
}

async function withVisibility<T extends { id: string; createdBy: string }>(user: PublicMember, goals: T[]) {
  const shares = await goalSharesFor(goals.map((goal) => goal.id));
  const byId = new Map(shares.map((share) => [share.goalId, share]));
  return goals
    .filter((goal) => {
      const share = byId.get(goal.id);
      if (!share || share.visibility === "shared" || share.visibility === "pending") return true;
      return goal.createdBy === user.id;
    })
    .map((goal) => ({
      ...goal,
      visibility: byId.get(goal.id)?.visibility ?? "shared",
      shareNotes: byId.get(goal.id)?.notes ?? "",
      reminder: byId.get(goal.id)?.reminder ?? false,
      completedAt: byId.get(goal.id)?.completedAt ?? null,
    }));
}

async function assertGoalAccess(user: PublicMember, goalId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const goal = await store().getMarriageGoal(goalId);
  if (!goal || goal.coupleLinkId !== link.id) {
    throw new Error("Goal not found.");
  }
  const [visible] = await withVisibility(user, [goal]);
  if (!visible) throw new Error("Goal not found.");
  return { link, goal, shareVisibility: visible.visibility };
}

export async function getCoupleMarriageGoalsForUser(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  const goals = await withVisibility(user, await store().listMarriageGoals(link.id));
  return { coupleLinkId: link.id, categories: MARRIAGE_GOAL_CATEGORIES, goals };
}

export async function createCoupleMarriageGoalForUser(user: PublicMember, body: Record<string, unknown>) {
  const link = await assertActiveCoupleWorkspace(user);
  const title = String(body.title ?? "").trim();
  if (!title) throw new Error("Add a goal title.");
  if (title.length > 200) throw new Error("Title is too long.");

  const milestones = parseMilestones(body.milestones) ?? [];
  const progress = progressFromMilestones(milestones);

  const record = await store().createMarriageGoal({
    coupleLinkId: link.id,
    createdBy: user.id,
    category: parseCategory(body.category),
    title,
    description: String(body.description ?? "").trim() || undefined,
    targetDate: String(body.targetDate ?? "").trim() || undefined,
    milestones,
  });

  if (progress > 0) {
    await store().updateMarriageGoal(record.id, { progress });
  }
  if (body.visibility === "personal") {
    await saveGoalShareFor({
      goalId: record.id,
      visibility: "personal",
      requestedBy: null,
      consentedBy: null,
    });
  }

  return getCoupleMarriageGoalsForUser(user);
}

export async function updateCoupleMarriageGoalForUser(
  user: PublicMember,
  goalId: string,
  body: Record<string, unknown>,
) {
  const { goal, shareVisibility } = await assertGoalAccess(user, goalId);
  const action = String(body.shareAction ?? "");
  if (action === "request-share") {
    if (goal.createdBy !== user.id) throw new Error("Only the person who wrote this goal can ask to share it.");
    await saveGoalShareFor({ goalId, visibility: "pending", requestedBy: user.id, consentedBy: null });
    const link = await assertActiveCoupleWorkspace(user);
    const partnerId = partnerIdFromLink(link, user.id);
    if (partnerId && partnerId !== user.id) {
      void notifyLinkedPartner({
        partnerId,
        coupleLinkId: link.id,
        kind: "goal",
        payload: {
          title: "A shared goal",
          body: "Your spouse asked to share a goal with you.",
          url: "/couples/marriage/goals",
        },
        dedupeKey: `couple-goal-invite:${goalId}:${partnerId}`,
      }).catch(() => undefined);
    }
    return getCoupleMarriageGoalsForUser(user);
  }
  if (action === "accept-share") {
    if (shareVisibility !== "pending" || goal.createdBy === user.id) {
      throw new Error("This goal is not waiting for your consent.");
    }
    await saveGoalShareFor({ goalId, visibility: "shared", requestedBy: goal.createdBy, consentedBy: user.id });
    if (goal.createdBy !== user.id) {
      const link = await assertActiveCoupleWorkspace(user);
      void notifyLinkedPartner({
        partnerId: goal.createdBy,
        coupleLinkId: link.id,
        kind: "goal",
        payload: {
          title: "A shared goal",
          body: "Your spouse accepted a goal you asked to share.",
          url: "/couples/marriage/goals",
        },
        dedupeKey: `couple-goal-accept:${goalId}:${goal.createdBy}`,
      }).catch(() => undefined);
    }
    return getCoupleMarriageGoalsForUser(user);
  }
  if (action === "decline-share") {
    if (shareVisibility !== "pending" || goal.createdBy === user.id) {
      throw new Error("This goal is not waiting for your consent.");
    }
    await saveGoalShareFor({ goalId, visibility: "personal", requestedBy: null, consentedBy: null });
    return getCoupleMarriageGoalsForUser(user);
  }
  if (body.notes !== undefined || body.reminder !== undefined || body.completed === true) {
    const current = (await goalSharesFor([goalId]))[0];
    await saveGoalShareFor({
      goalId,
      visibility: current?.visibility ?? "shared",
      requestedBy: current?.requestedBy ?? null,
      consentedBy: current?.consentedBy ?? null,
      notes: body.notes !== undefined ? String(body.notes).slice(0, 2000) : undefined,
      reminder: body.reminder !== undefined ? body.reminder === true : undefined,
      completedAt: body.completed === true ? new Date().toISOString() : undefined,
    });
  }

  const milestones = parseMilestones(body.milestones);
  const title = body.title !== undefined ? String(body.title).trim() : undefined;
  if (title !== undefined && !title) throw new Error("Title cannot be empty.");

  const nextMilestones = milestones ?? goal.milestones;
  const progress =
    body.progress !== undefined
      ? Math.min(100, Math.max(0, Number(body.progress) || 0))
      : progressFromMilestones(nextMilestones);

  await store().updateMarriageGoal(goalId, {
    ...(body.category !== undefined ? { category: parseCategory(body.category) } : {}),
    ...(title !== undefined ? { title } : {}),
    ...(body.description !== undefined
      ? { description: String(body.description).trim() || null }
      : {}),
    ...(body.targetDate !== undefined
      ? { targetDate: String(body.targetDate).trim() || null }
      : {}),
    progress,
    ...(milestones !== undefined ? { milestones: nextMilestones } : {}),
  });

  return getCoupleMarriageGoalsForUser(user);
}

export async function deleteCoupleMarriageGoalForUser(user: PublicMember, goalId: string) {
  await assertGoalAccess(user, goalId);
  await store().deleteMarriageGoal(goalId);
  return getCoupleMarriageGoalsForUser(user);
}

export async function toggleCoupleMarriageGoalMilestoneForUser(
  user: PublicMember,
  goalId: string,
  milestoneId: string,
) {
  const { goal } = await assertGoalAccess(user, goalId);
  const milestones = goal.milestones.map((m) =>
    m.id === milestoneId ? { ...m, done: !m.done } : m,
  );
  const progress = progressFromMilestones(milestones);
  await store().updateMarriageGoal(goalId, { milestones, progress });
  return getCoupleMarriageGoalsForUser(user);
}
