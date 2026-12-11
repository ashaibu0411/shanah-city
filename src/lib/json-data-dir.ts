import path from "path";

/** Production JSON lives in data/. Isolated tests use AUTH_DATA_DIR and never read production files. */
export function jsonDataDir() {
  if (process.env.MARRIAGE_E2E_ISOLATED === "1") {
    const override = process.env.AUTH_DATA_DIR?.trim();
    if (override) return path.resolve(override);
  }
  return path.join(process.cwd(), "data");
}

export function jsonDataFile(name: string) {
  return path.join(jsonDataDir(), name);
}
