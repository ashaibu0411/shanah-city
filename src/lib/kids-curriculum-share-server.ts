import { prisma } from "@/lib/db";
import { canAccessKidsMinistry } from "@/lib/kids-access-server";
import { listKidsAssignments, listKidsVolunteerProfiles } from "@/lib/kids-workspace-server";
import { listAssignableKidsTeam } from "@/lib/kids-ministry-policy-server";
import { Q1_2027_ROOMS } from "@/lib/kids-curriculum-2027-q1";
import { TEENS_CURRICULUM_LABEL } from "@/lib/kids-teen-differentiation";
import { CURRICULUM_SHARE_ROOMS, curriculumShareCandidate, curriculumSharePath, type CurriculumShareRoom } from "@/lib/kids-curriculum-share";
import { sendPushToUsers } from "@/lib/push-server";

export async function curriculumShareRecipients(room: CurriculumShareRoom, senderId: string) {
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
  return checked.filter((member): member is NonNullable<typeof member> => member !== null)
    .sort((a, b) => Number(b.assigned) - Number(a.assigned) || a.name.localeCompare(b.name));
}

export async function shareKidsCurriculum(room: CurriculumShareRoom, senderId: string, recipientIds: string[]) {
  // Revalidate all recipients on the server immediately before the write.
  const eligible = await curriculumShareRecipients(room, senderId);
  const allowed = new Set(eligible.map(member => member.id));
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
  const claims = await prisma.$transaction(recipientIds.map(userId => prisma.pushInboxItem.createMany({
    data: [{ userId, title: payload.title, body: payload.body, href: payload.url, dedupeKey }],
    skipDuplicates: true,
  })));
  const newIds = recipientIds.filter((_, index) => claims[index].count === 1);
  // Push is best effort, respects existing Kids notification preferences and reuses the inbox key.
  const delivery = newIds.length ? await sendPushToUsers(newIds, payload, "kids", { inboxDedupeKey: dedupeKey }).catch(() => null) : null;
  return { added: newIds.length, alreadyShared: recipientIds.length - newIds.length, pushDelivered: delivery?.deliveredUsers ?? 0 };
}
