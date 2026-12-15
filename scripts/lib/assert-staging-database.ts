/**
 * Hard guard for staging-only ops scripts.
 * Refuses any DATABASE_URL that is not Neon soft-flower (shanah-city-staging).
 */
export const STAGING_DATABASE_MARKERS = ["soft-flower", "late-moon-18456188"] as const;

export function assertStagingDatabaseUrl(databaseUrl = process.env.DATABASE_URL ?? ""): void {
  const url = databaseUrl.trim();
  if (!url) {
    throw new Error("Refusing to run: DATABASE_URL is missing. Staging Neon soft-flower is required.");
  }
  const looksLikeStaging = STAGING_DATABASE_MARKERS.some((marker) => url.includes(marker));
  if (!looksLikeStaging) {
    throw new Error(
      "Refusing to run: DATABASE_URL is not shanah-city-staging (soft-flower). Production writes are forbidden.",
    );
  }
  if (/red-surf-98807264|shy-math-aujxfhs0|shanah-city-db(?!-staging)/i.test(url)) {
    throw new Error("Refusing to run: DATABASE_URL looks like production Neon. Staging only.");
  }
}
