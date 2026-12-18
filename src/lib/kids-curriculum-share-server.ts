import { prisma } from "@/lib/db";
import type { PublicMember } from "@/lib/auth-types";
import { canAccessKidsMinistry, canManageKidsMinistry } from "@/lib/kids-access-server";
import { listKidsAssignments, listKidsVolunteerProfiles } from "@/lib/kids-workspace-server";
import { listAssignableKidsTeam } from "@/lib/kids-ministry-policy-server";
import { Q1_2027_ROOMS } from "@/lib/kids-curriculum-2027-q1";
import { TEENS_CURRICULUM_LABEL } from "@/lib/kids-teen-differentiation";
import { CURRICULUM_SHARE_ROOMS, curriculumShareCandidate, curriculumSharePath, curriculumSharePermission, hasCurriculumForwardPermission, type CurriculumShareRoom } from "@/lib/kids-curriculum-share";
import { sendPushToUsers } from "@/lib/push-server";

export async function curriculumShareAccess(user: PublicMember) {
  if (!(await canAccessKidsMinistry(user))) return { canDelegate: false, rooms: [] as CurriculumShareRoom[] };
  if (await canManageKidsMinistry(user)) return { canDelegate: true, rooms: [...CURRICULUM_SHARE_ROOMS] };
  const [profiles, assignments, grants] = await Promise.all([
    listKidsVolunteerProfiles(),
    listKidsAssignments(),
    prisma.delegatedPermission.findMany({
      where: { userId: user.id, active: true, permission: { in: CURRICULUM_SHARE_ROOMS.map(curriculumSharePermission) } },
      select: { permission: true, active: true },
    }),
  ]);
  const profile = profiles.find(item => item.userId === user.id);
  const rooms = CURRICULUM_SHARE_ROOMS.filter((room, index) =>
    hasCurriculumForwardPermission(room, Boolean(profile && curriculumShareCandidate(profile, assignments, Q1_2027_ROOMS[index])), grants));
  return { canDelegate: false, rooms };
}

export async function curriculumShareRecipients(room: CurriculumShareRoom, user: PublicMember) {
  const access = await curriculumShareAccess(user);
  if (!access.rooms.includes(room)) return null;
  const senderId = user.id;

  const ageGroup = Q1_2027_ROOMS[CURRICULUM_SHARE_ROOMS.indexOf(room)];
  const [profiles, assignments, team] = await Promise.all([listKidsVolunteerProfiles(), listKidsAssignments(), listAssignableKidsTeam()]);
  const byId = new Map(profiles.map(profile => [profile.userId, profile]));
  const candidates = team.filter(member => {
    const profile = byId.get(member.id);
    return member.id !== senderId && Boolean(profile && curriculumShareCandidate(profile, assignments, ageGroup));
  });
  const checked = await Promise.all(candidates.map(async member => {
    if (!(await canAccessKidsMinistry({ id: member.id }))) return null;
    const assigned = assignments.some(row => row.userId === member.id && row.ageGroup === ageGroup
      && row.role === "teacher" && row.status === "confirmed"
      && row.serviceDate >= "2027-01-01" && row.serviceDate <= "2027-03-31");
    return { id: member.id, name: member.name, role: member.ministryRole === "leader" ? "Leader" : "Teacher", assigned };
  }));
  const recipients = checked.filter((member): member is NonNullable<typeof member> => member !== null)
    .sort((a, b) => Number(b.assigned) - Number(a.assigned) || a.name.localeCompare(b.name));
  const delegated = access.canDelegate ? await prisma.delegatedPermission.findMany({
    where: { permission: curriculumSharePermission(room), active: true, userId: { in: recipients.map(member => member.id) } },
    select: { userId: true },
  }) : [];
  const enabled = new Set(delegated.map(grant => grant.userId));
  return { canDelegate: access.canDelegate, recipients: recipients.map(member => ({ ...member, forwardingEnabled: enabled.has(member.id) })) };
}

export async function shareKidsCurriculum(room: CurriculumShareRoom, user: PublicMember, recipientIds: string[], allowForwarding = false) {
  // Revalidate actor and recipients on the server immediately before writing.
  const eligible = await curriculumShareRecipients(room, user);
  if (!eligible || (allowForwarding && !eligible.canDelegate)) return null;
  const allowed = new Set(eligible.recipients.map(member => member.id));
  if (recipientIds.some(id => !allowed.has(id))) return null;
  const roomLabel = room === "youth" ? TEENS_CURRICULUM_LABEL : Q1_2027_ROOMS[CURRICULUM_SHARE_ROOMS.indexOf(room)];
  const payload = {
    title: "Review Q1 2027 curriculum",
    body: roomLabel + " — please review the 13-week teaching plan for the new year.",
    url: curriculumSharePath(room),
  };
  // Deduplicate repeat requests for the same classroom and recipient on the same day.
  const dedupeKey = "kids-curriculum-share:2027-q1:" + room + ":" + new Date().toISOString().slice(0, 10);
  // Durable in-app inbox first; works even with push disabled or no registered device.
  const claims = await prisma.$transaction(async tx => {
    const result = await Promise.all(recipientIds.map(userId => tx.pushInboxItem.createMany({
      data: [{ userId, title: payload.title, body: payload.body, href: payload.url, dedupeKey }],
      skipDuplicates: true,
    })));
    if (allowForwarding) {
      const permission = curriculumSharePermission(room);
      await Promise.all(recipientIds.map(userId => tx.delegatedPermission.upsert({
        where: { userId_permission: { userId, permission } },
        create: { userId, permission, grantedBy: user.id, active: true },
        update: { grantedBy: user.id, active: true },
      })));
    }
    return result;
  });
  const newIds = recipientIds.filter((_, index) => claims[index].count === 1);
  // Push is best effort, respects existing Kids notification preferences and reuses the inbox key.
  const delivery = newIds.length ? await sendPushToUsers(newIds, payload, "kids", { inboxDedupeKey: dedupeKey }).catch(() => null) : null;
  return { added: newIds.length, alreadyShared: recipientIds.length - newIds.length, pushDelivered: delivery?.deliveredUsers ?? 0, forwardingGranted: allowForwarding ? recipientIds.length : 0 };
}

export async function removeCurriculumForwarding(room: CurriculumShareRoom, user: PublicMember, recipientId: string) {
  if (!(await canAccessKidsMinistry(user)) || !(await canManageKidsMinistry(user))) return false;
  await prisma.delegatedPermission.updateMany({
    where: { userId: recipientId, permission: curriculumSharePermission(room), active: true },
    data: { active: false },
  });
  return true;
}
