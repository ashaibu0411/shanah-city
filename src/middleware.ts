import { NextRequest, NextResponse } from "next/server";

/**
 * Public church pages use their own visitor-facing layout on the custom
 * church domain. All routes on the original app domain remain unchanged.
 */
const publicPages = new Set(["/", "/visit", "/about", "/ministries", "/messages", "/watch", "/events", "/contact", "/giving", "/app"]);
const standalonePublicPages = new Set(["/sms-consent", "/privacy", "/terms"]);

export function middleware(request: NextRequest) {
  const host = (request.headers.get("host") || "").toLowerCase().split(":")[0];
  const path = request.nextUrl.pathname.replace(/\/$/, "") || "/";

  if (path === "/design-preview" || path.startsWith("/design-preview/")) {
    const headers = new Headers(request.headers);
    headers.set("x-shanah-design-preview", "1");
    return NextResponse.next({ request: { headers } });
  }

  if (path === "/privacy" && (host === "shanahcity.org" || host === "www.shanahcity.org")) {
    const url = request.nextUrl.clone();
    url.pathname = "/api/public-privacy";
    return NextResponse.rewrite(url);
  }
  if (standalonePublicPages.has(path)) {
    const headers = new Headers(request.headers);
    headers.set("x-shanah-standalone-public", "1");
    return NextResponse.next({ request: { headers } });
  }
  // The campaign is a visitor-facing page on every deployment, not a member-only route.
  if (path === "/building-fund" || path === "/church-site/building-fund") {
    const headers = new Headers(request.headers);
    headers.set("x-shanah-public-home", "1");
    if (path === "/church-site/building-fund") return NextResponse.next({ request: { headers } });
    const url = request.nextUrl.clone();
    url.pathname = "/church-site/building-fund";
    return NextResponse.rewrite(url, { request: { headers } });
  }
  const stagingPublicWebsite =
    process.env.VERCEL_ENV === "preview" && process.env.STAGING_PUBLIC_WEBSITE_PREVIEW?.trim() === "1";
  const churchSiteMiracle =
    path === "/church-site/miracle-wall" || path.startsWith("/church-site/miracle-wall/");
  if (
    (stagingPublicWebsite && (path === "/church-site" || path.startsWith("/church-site/")))
    || churchSiteMiracle
  ) {
    const headers = new Headers(request.headers);
    headers.set("x-shanah-public-home", "1");
    if (path === "/church-site/miracle-wall") headers.set("x-shanah-dark-header", "1");
    return NextResponse.next({ request: { headers } });
  }
  const publicHost = host === "shanahcity.org" || host === "www.shanahcity.org";
  const websitePreview = process.env.VERCEL_ENV === "preview"
    && process.env.VERCEL_GIT_COMMIT_REF === "feature/public-website-reference-v3"
    && [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].includes(host);
  if (
    (publicHost || websitePreview) &&
    (path === "/miracle-wall" || path.startsWith("/miracle-wall/"))
  ) {
    const headers = new Headers(request.headers);
    headers.set("x-shanah-public-home", "1");
    if (path === "/miracle-wall") headers.set("x-shanah-dark-header", "1");
    const url = request.nextUrl.clone();
    url.pathname = `/church-site${path}`;
    return NextResponse.rewrite(url, { request: { headers } });
  }
  if ((publicHost || websitePreview) && publicPages.has(path)) {
    const headers = new Headers(request.headers);
    headers.set("x-shanah-public-home", "1");
    const url = request.nextUrl.clone();
    url.pathname = path === "/" ? "/church-site" : `/church-site${path}`;
    return NextResponse.rewrite(url, { request: { headers } });
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/church-site",
    "/church-site/:path*",
    "/",
    "/visit",
    "/about",
    "/ministries",
    "/messages",
    "/watch",
    "/events",
    "/contact",
    "/giving",
    "/building-fund",
    "/app",
    "/miracle-wall",
    "/miracle-wall/:path*",
    "/sms-consent",
    "/privacy",
    "/terms",
    "/design-preview",
    "/design-preview/:path*",
  ],
};
