import { SHANAH_POWER_COUPLES_GROUP_ID } from "@/lib/church-groups";
import { WORSHIP_GROUP_ID } from "@/lib/worship-types";

const POWER_COUPLES_GROUP_PATH = `/groups/${SHANAH_POWER_COUPLES_GROUP_ID}`;

export type PageBackLink = {
  href: string;
  label: string;
};

const choirGroupPath = `/groups/${encodeURIComponent(WORSHIP_GROUP_ID)}`;

/** Top-level routes that already have bottom nav / hub entry — no back chip. */
const ROOT_PATHS = new Set([
  "/",
  "/featured",
  "/community",
  "/devotions",
  "/live",
  "/groups",
  "/messages",
  "/profile",
  "/give",
  "/sign-in",
  "/sign-up",
  "/meetings",
  "/about",
  "/privacy",
  "/training",
  "/shop",
  "/sermons",
  "/photos",
  "/guest",
  "/couples",
  "/miracle-wall",
]);

export function resolvePageBackLink(
  pathname: string,
  searchParams?: URLSearchParams | null,
): PageBackLink | null {
  const path = pathname.replace(/\/$/, "") || "/";
  if (ROOT_PATHS.has(path)) {
    return null;
  }

  if (path === "/worship") {
    return { href: choirGroupPath, label: "Back to choir" };
  }

  if (path === "/worship/service") {
    return { href: "/worship", label: "Back to worship hub" };
  }

  if (path === "/worship/run-sheet") {
    const date = searchParams?.get("date")?.trim();
    const time = searchParams?.get("time")?.trim();
    if (date && time) {
      const query = new URLSearchParams({ date, time });
      return {
        href: `/worship?${query.toString()}`,
        label: "Back to worship planner",
      };
    }
    return { href: "/worship", label: "Back to worship hub" };
  }

  if (path.startsWith("/worship/")) {
    return { href: choirGroupPath, label: "Back to choir" };
  }

  if (path === POWER_COUPLES_GROUP_PATH || path.startsWith(`${POWER_COUPLES_GROUP_PATH}/`)) {
    return null;
  }

  if (path.startsWith("/groups/")) {
    if (
      path === `${choirGroupPath}/setlists` ||
      path === `${choirGroupPath}/rehearsal` ||
      path === `${choirGroupPath}/calendar` ||
      path === `${choirGroupPath}/team` ||
      path === `${choirGroupPath}/announcements` ||
      path.startsWith(`${choirGroupPath}/academy`) ||
      path.startsWith(`${choirGroupPath}/connect`) ||
      path.startsWith(`${choirGroupPath}/resources`) ||
      path.startsWith(`${choirGroupPath}/song-suggestions`) ||
      path.startsWith(`${choirGroupPath}/availability`)
    ) {
      return { href: choirGroupPath, label: "Back to worship home" };
    }

    if (path === choirGroupPath) {
      const deepSection = ["chat", "calendar", "info", "manage", "polls", "report", "training", "guests"];
      const onSubSection = deepSection.some((key) => searchParams?.get(key) === "1");
      if (!onSubSection) {
        return null;
      }
      return { href: choirGroupPath, label: "Back to worship home" };
    }
    return { href: "/groups", label: "Back to groups" };
  }

  if (path.startsWith("/couples/")) {
    if (path === "/couples/marriage" || path.startsWith("/couples/marriage/")) {
      return null;
    }
    if (path === "/couples/community" || path.startsWith("/couples/community/")) {
      return null;
    }
    if (path.startsWith("/groups/group-shanah-power-couples")) {
      return null;
    }
    return { href: "/couples", label: "Back to Couples Hub" };
  }

  if (path.startsWith("/admin")) {
    if (path === "/admin" || path === "/admin/communications" || path.startsWith("/admin/communications/")) return null;
    return { href: "/admin", label: "Back to admin" };
  }

  if (path.startsWith("/devotions/")) {
    return null;
  }

  if (path.startsWith("/training/handout/")) {
    return { href: "/training", label: "Back to training" };
  }

  if (path.startsWith("/alerts/")) {
    return { href: "/", label: "Back to home" };
  }

  if (path.startsWith("/comms/")) {
    return { href: "/groups", label: "Back to groups" };
  }

  if (path === "/follow-up" || path === "/admin/guests") {
    return { href: "/groups", label: "Back to groups" };
  }

  if (/^\/follow-up\/guests\/[^/]+$/.test(path)) {
    return { href: "/follow-up/guests", label: "Back to guests" };
  }

  const adminGuestMatch = path.match(/^\/admin\/guests\/([^/]+)$/);
  const adminSections = new Set(["directory", "assignments", "callbacks", "referrals", "reports", "team"]);
  if (adminGuestMatch && !adminSections.has(adminGuestMatch[1])) {
    return { href: "/admin/guests/directory", label: "Back to guests" };
  }

  if (path.startsWith("/miracle-wall/") || path.startsWith("/admin/miracle-wall")) {
    return { href: "/miracle-wall", label: "Back to Miracle Wall" };
  }

  if (path.startsWith("/follow-up/")) {
    return { href: "/follow-up", label: "Back" };
  }

  if (path.startsWith("/admin/guests/")) {
    return { href: "/admin/guests", label: "Back" };
  }

  if (path.startsWith("/ministry-reports")) {
    return { href: "/groups", label: "Back to groups" };
  }

  if (path.startsWith("/kids-ministry")) {
    return { href: "/", label: "Back to home" };
  }

  if (path.startsWith("/give/")) {
    return { href: "/give", label: "Back to giving" };
  }

  if (path === "/finance") {
    return null;
  }

  if (path.startsWith("/finance/")) {
    return null;
  }

  if (path === "/covenant") {
    return null;
  }

  if (path.startsWith("/shop/")) {
    return { href: "/shop", label: "Back to shop" };
  }

  const depth = path.split("/").filter(Boolean).length;
  if (depth >= 2) {
    return { href: "/", label: "Back to home" };
  }

  return null;
}
