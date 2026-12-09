import assert from "node:assert/strict";
import {
  COVENANT_COMMUNITY_AUTHOR,
  covenantCommunityAccess,
  isCovenantCommunityPost,
  postsForGeneralCommunityFeed,
} from "../src/lib/covenant-community-privacy";
import { communityPostVisualType, communityPostVisualTypeLabel } from "../src/lib/community-post-display";
import { COVENANT_WELCOME_CONTENT } from "../src/lib/covenant-community-privacy";

const welcome = {
  id: "cpost-welcome",
  targetGroupId: "group-covenant-partners",
  type: "announcement" as const,
  content: COVENANT_WELCOME_CONTENT,
  author: COVENANT_COMMUNITY_AUTHOR,
};
const publicPost = { id: "public", targetGroupId: undefined, type: "general" as const, content: "Sunday service" };

assert.equal(covenantCommunityAccess({ signedIn: false, seniorPastor: true, covenantManager: true, activeCommunityPartner: true }), false);
assert.equal(covenantCommunityAccess({ signedIn: true, seniorPastor: false, covenantManager: false, activeCommunityPartner: false }), false);
assert.equal(covenantCommunityAccess({ signedIn: true, seniorPastor: true, covenantManager: false, activeCommunityPartner: false }), true);
assert.equal(covenantCommunityAccess({ signedIn: true, seniorPastor: false, covenantManager: true, activeCommunityPartner: false }), true);
assert.equal(covenantCommunityAccess({ signedIn: true, seniorPastor: false, covenantManager: false, activeCommunityPartner: true }), true);

const feed = postsForGeneralCommunityFeed([welcome, publicPost]);
assert.deepEqual(feed.map((post) => post.id), ["public"]);
assert.equal(isCovenantCommunityPost(welcome), true);
assert.equal(communityPostVisualType(welcome), "welcome");
assert.equal(communityPostVisualTypeLabel("welcome"), "Welcome");
assert.equal(communityPostVisualType({ type: "announcement", content: "Church picnic", targetGroupId: undefined }), "event");

console.log("covenant community privacy ok");
