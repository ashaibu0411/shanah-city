import { canSeeBirthdayCelebration, isBirthdayCelebrationPost } from "@/lib/birthday-center";
import { isSeniorPastor } from "@/lib/marriage-counselor-assignment-authority";
import { parseMemberParticipationType } from "@/lib/member-participation";
import { canAccessCovenantCommunity } from "@/lib/covenant-community-access";
import { isCovenantCommunityPost } from "@/lib/covenant-community-privacy";
import { presentCommunityPostForViewer } from "@/lib/community-poster";
import { isConfirmedCommunityQaContent } from "@/lib/community-qa-content";
import type { Comment, CommunityPost, UnavailabilityRequest } from "@/lib/member-types";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getMemberGroupIds } from "@/lib/admin-people-server";
import { getUserById } from "@/lib/auth-server";
import { useDatabase } from "@/lib/use-database";
import * as memberDb from "@/lib/stores/member-db";
import * as memberJson from "@/lib/stores/member-json";

const store = () => (useDatabase() ? memberDb : memberJson);

export const getCommunityPosts = () => store().getCommunityPosts();

function withoutConfirmedQaPosts(posts: CommunityPost[]) {
  return posts.filter(
    (post) =>
      !isConfirmedCommunityQaContent({
        authorId: post.authorId,
        author: post.author,
        content: post.content,
        mediaUrl: post.mediaUrl,
        mediaItems: post.mediaItems,
      }),
  );
}

function withoutCovenantCommunityPosts(posts: CommunityPost[]) {
  return posts.filter((post) => !isCovenantCommunityPost(post));
}

/** Posts this viewer may see on the general Community feed. Covenant Partners posts are never included. */
export async function listVisibleCommunityPosts(viewerId?: string | null) {
  const posts = withoutCovenantCommunityPosts(withoutConfirmedQaPosts(await getCommunityPosts()));
  if (!viewerId) {
    return posts.filter((post) => !post.targetGroupId && !isBirthdayCelebrationPost(post));
  }

  const viewer = await getUserById(viewerId);
  const admin = Boolean(viewer && ((await canManageAsAdmin(viewer)) || (await isSeniorPastor(viewer))));
  const visible = posts.filter((post) => {
    if (!isBirthdayCelebrationPost(post)) return true;
    return canSeeBirthdayCelebration(viewer ? {
      campusId: viewer.campusId,
      participationType: parseMemberParticipationType(viewer.participationType),
      admin,
    } : null);
  });
  if (admin) return visible;

  const groupIds = await getMemberGroupIds(viewerId);
  return visible.filter((post) => {
    if (!post.targetGroupId) return true;
    return groupIds.includes(post.targetGroupId);
  });
}

export async function listCovenantCommunityPosts(viewerId?: string | null) {
  if (!(await canAccessCovenantCommunity(viewerId))) return [];
  return withoutConfirmedQaPosts(await getCommunityPosts()).filter((post) => isCovenantCommunityPost(post));
}

export async function communityPostReadable(
  post: Pick<CommunityPost, "id" | "targetGroupId">,
  viewerId?: string | null,
) {
  if (isCovenantCommunityPost(post)) return canAccessCovenantCommunity(viewerId);
  const visible = await listVisibleCommunityPosts(viewerId);
  return visible.some((entry) => entry.id === post.id);
}

export async function getCommunityPostsForViewer(viewerId?: string | null) {
  const posts = await listVisibleCommunityPosts(viewerId);
  return posts.map(presentCommunityPostForViewer);
}
export const saveCommunityPosts = (posts: CommunityPost[]) => store().saveCommunityPosts(posts);
export const addCommunityPost = (post: CommunityPost) => store().addCommunityPost(post);
export const addCommentToPost = (postId: string, comment: Comment) =>
  store().addCommentToPost(postId, comment);
export const updateCommentOnPost = (postId: string, commentId: string, content: string) =>
  store().updateCommentOnPost(postId, commentId, content);
export const deleteCommentFromPost = (postId: string, commentId: string) =>
  store().deleteCommentFromPost(postId, commentId);
export const getCommentOnPost = (postId: string, commentId: string) =>
  store().getCommentOnPost(postId, commentId);
export const reactToPost = (postId: string) => store().reactToPost(postId);
export const getCommunityPostById = (postId: string) => store().getCommunityPostById(postId);
export const updateCommunityPost = (
  postId: string,
  update: Partial<
    Pick<CommunityPost, "content" | "type" | "targetGroupId" | "targetGroupName" | "authorId" | "author">
  >,
) => store().updateCommunityPost(postId, update);
export const deleteCommunityPost = (postId: string) => store().deleteCommunityPost(postId);
export const upsertUrgentAlertCommunityPost = (
  input: Parameters<typeof memberJson.upsertUrgentAlertCommunityPost>[0],
) => store().upsertUrgentAlertCommunityPost(input);
export const getVolunteerCheckIns = () => store().getVolunteerCheckIns();
export const addVolunteerCheckIn = (
  entry: Parameters<typeof memberJson.addVolunteerCheckIn>[0],
) => store().addVolunteerCheckIn(entry);
export const getKidCheckIns = () => store().getKidCheckIns();
export const addKidCheckIn = (entry: Parameters<typeof memberJson.addKidCheckIn>[0]) =>
  store().addKidCheckIn(entry);
export const checkoutKid = (id: string, checkedOutBy?: string) => store().checkoutKid(id, checkedOutBy);
export const verifyCheckoutKid = (
  id: string,
  input: { securityCode: string; checkedOutBy: string },
) => store().verifyCheckoutKid(id, input);
export const getUnavailabilityRequests = () => store().getUnavailabilityRequests();
export const addUnavailabilityRequest = (
  request: Parameters<typeof memberJson.addUnavailabilityRequest>[0],
) => store().addUnavailabilityRequest(request);
export const updateUnavailabilityRequest = (
  id: string,
  update: Partial<UnavailabilityRequest>,
) => store().updateUnavailabilityRequest(id, update);

export function distanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const earthRadius = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isAtChurch(
  lat: number,
  lng: number,
  churchLat: number,
  churchLng: number,
  radiusMeters = 200,
) {
  const meters = distanceMeters(lat, lng, churchLat, churchLng);
  return { atChurch: meters <= radiusMeters, distanceMeters: Math.round(meters) };
}
