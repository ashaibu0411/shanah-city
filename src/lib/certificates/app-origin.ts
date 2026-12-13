export const CANONICAL_APP_ORIGIN = "https://shanahcity.org";

/** Production Vercel aliases are a different site from shanahcity.org, so they do not receive the church session cookie. */
export function isProductionVercelHost(host: string) {
  const name = host.toLowerCase().split(":")[0];
  if (name === "shanah-city.vercel.app") return true;
  if (name === "shanah-city-zaqnombre-9816s-projects.vercel.app") return true;
  if (name === "shanah-city-git-main-zaqnombre-9816s-projects.vercel.app") return true;
  return /^shanah-city-[a-z0-9]+-zaqnombre-9816s-projects\.vercel\.app$/.test(name);
}

export function shouldCanonicalizeProductionHost(host: string, vercelEnv: string | undefined) {
  return vercelEnv === "production" && isProductionVercelHost(host);
}

export function canonicalAppUrl(pathname: string, search = "") {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const query = search ? (search.startsWith("?") ? search : `?${search}`) : "";
  return `${CANONICAL_APP_ORIGIN}${path}${query}`;
}

export const CERTIFICATE_SIGN_IN = `${CANONICAL_APP_ORIGIN}/sign-in?next=%2Fadmin%2Fcertificates`;
export const CERTIFICATE_HOME = `${CANONICAL_APP_ORIGIN}/admin/certificates`;
