const PRODUCTION_DATABASE_HOST = "ep-young-glade-auv3jgsb";

const SYNTHETIC_EMAIL_DOMAINS = ["@shanah-city-qa.invalid", "@example.invalid"];

export function isSyntheticTestEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  return SYNTHETIC_EMAIL_DOMAINS.some((domain) => normalized.endsWith(domain));
}

/** Synthetic fixture addresses are refused when this process is pointed at production. */
export function syntheticMemberBlocked(
  email: string,
  env: { databaseUrl?: string; vercelEnv?: string; syntheticDatabase?: string } = {
    databaseUrl: process.env.DATABASE_URL,
    vercelEnv: process.env.VERCEL_ENV,
    syntheticDatabase: process.env.SYNTHETIC_QA_DATABASE,
  },
) {
  if (!isSyntheticTestEmail(email)) return false;
  if ((env.databaseUrl ?? "").includes(PRODUCTION_DATABASE_HOST)) return true;
  return env.vercelEnv === "production" && env.syntheticDatabase !== "isolated";
}

export function assertProductionAcceptsMemberEmail(email: string) {
  if (syntheticMemberBlocked(email)) {
    throw new Error("Synthetic test accounts cannot be created in the production database.");
  }
}
