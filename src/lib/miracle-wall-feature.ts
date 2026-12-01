/**
 * Miracle Wall — church-wide prayer wall (MVP).
 * Default off until MIRACLE_WALL_ENABLED is set for preview/production pilot.
 */
export function isMiracleWallEnabled(): boolean {
  const v = process.env.MIRACLE_WALL_ENABLED?.trim();
  return v === "1" || v === "true";
}

export function miracleWallClientEnabled(): boolean {
  const v = process.env.NEXT_PUBLIC_MIRACLE_WALL_ENABLED?.trim();
  return v === "1" || v === "true";
}

/** UI routes render only when both server and public flag are on (preview-safe). */
export function miracleWallPilotUiEnabled(): boolean {
  return isMiracleWallEnabled() && miracleWallClientEnabled();
}