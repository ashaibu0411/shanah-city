import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CommunityFeed } from "@/components/community/CommunityFeed";
import { CommunityV6LightShell } from "@/components/community/CommunityV6LightShell";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { attachCanManageToPostComments } from "@/lib/community-comment-access";
import { enrichCommunityPostsForViewer } from "@/lib/community-comment-reaction-server";
import { attachCanManageToPosts } from "@/lib/community-post-access";
import { presentCommunityPostForViewer } from "@/lib/community-poster";
import { canAccessCovenantCommunity } from "@/lib/covenant-community-access";
import { COVENANT_GROUP_ID } from "@/lib/covenant-partners/logic";
import { listCovenantCommunityPosts } from "@/lib/member-server";
import "../community-refresh.css";
import "../community-social-feed-v6.css";
import "../community-premium-v8.css";

export const dynamic = "force-dynamic";

export default async function CovenantCommunityPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) redirect("/sign-in?next=/community/covenant");
  const allowed = await canAccessCovenantCommunity(user.id);
  if (!allowed) {
    return (
      <main className="mx-auto w-full max-w-lg px-4 py-8 pb-28">
        <Link href="/covenant" className="inline-flex min-h-11 items-center text-sm font-semibold text-night-800">My Covenant Partnership</Link>
        <h1 className="mt-4 font-display text-2xl text-night-900">Covenant Partners</h1>
        <p className="mt-2 text-night-700">This community is private to enrolled partners.</p>
      </main>
    );
  }
  const isAdmin = await canManageAsAdmin(user);
  const posts = (await listCovenantCommunityPosts(user.id)).map(presentCommunityPostForViewer);
  const enriched = await enrichCommunityPostsForViewer(posts, user.id);
  const visible = attachCanManageToPostComments(attachCanManageToPosts(enriched, user, isAdmin), user, isAdmin);
  return (
    <main className="community-page community-refresh sc-v6-social-feed community-premium-v8 min-w-0 max-w-full overflow-x-clip pb-28">
      <CommunityV6LightShell />
      <div className="community-page-solid community-v6-shell">
        <div className="mx-auto w-full max-w-3xl px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <Link href="/covenant" className="inline-flex min-h-11 items-center text-sm font-semibold">My Covenant Partnership</Link>
          <h1 className="font-display text-2xl">Covenant Partners</h1>
          <p className="mb-4 text-sm text-night-600">A private community. Contribution amounts are not posted here.</p>
        </div>
        <CommunityFeed
          initialPosts={visible}
          initialGroupId={COVENANT_GROUP_ID}
          groupFilterLabel="Covenant Partners"
          hideFilterTabs
          hideComposer
          stackedLayout="v8"
        />
      </div>
    </main>
  );
}
