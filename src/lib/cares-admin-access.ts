/** Pure Shanah Cares oversight rules. Server checks still resolve Admin Group
 * membership and the Senior Pastor assignment before calling these helpers. */
export function caresOverseerMayView(input: {
  signedIn: boolean;
  isMember: boolean;
  isLeader: boolean;
  isAssistant: boolean;
  isAdminGroup: boolean;
  isSeniorPastor: boolean;
}) {
  if (!input.signedIn) return false;
  return input.isMember || input.isLeader || input.isAssistant || input.isAdminGroup || input.isSeniorPastor;
}

export function caresActorMayManage(input: {
  isLeader: boolean;
  isAssistant: boolean;
  isAdminGroup: boolean;
  isSeniorPastor: boolean;
}) {
  return input.isLeader || input.isAssistant || input.isAdminGroup || input.isSeniorPastor;
}
