import { COVENANT_GROUP_ID } from "@/lib/covenant-partners/logic";

export const COVENANT_COMMUNITY_AUTHOR = "Shanah City · Covenant Partners";

export const COVENANT_WELCOME_CONTENT =
  "Welcome to Covenant Partners. This is a private place for encouragement, prayer, testimonies, and the vision of Shanah City. Contribution amounts and balances are never shared here.";

export function isCovenantCommunityPost(post: { targetGroupId?: string | null }) {
  return post.targetGroupId === COVENANT_GROUP_ID;
}

export function covenantCommunityAccess(input: {
  signedIn: boolean;
  seniorPastor: boolean;
  covenantManager: boolean;
  activeCommunityPartner: boolean;
}) {
  if (!input.signedIn) return false;
  return input.seniorPastor || input.covenantManager || input.activeCommunityPartner;
}

export function postsForGeneralCommunityFeed<T extends { targetGroupId?: string | null }>(posts: T[]) {
  return posts.filter((post) => !isCovenantCommunityPost(post));
}
