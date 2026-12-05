/** Preview deployments share production data. They must not write gifts or contact donors. */
export function financePreviewWritesBlocked() {
  return process.env.VERCEL_ENV === "preview";
}
