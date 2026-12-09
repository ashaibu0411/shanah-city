export function certificateAccessAllowed(input: { seniorPastor: boolean; admin: boolean }) {
  return input.seniorPastor || input.admin;
}
