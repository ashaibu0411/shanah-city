export const MAX_RECORDING_BYTES = 100 * 1024 * 1024;
export function validMeetingDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function canAssignMeetingAction(plan: { year: number; status: string } | null, assigned: boolean) {
  return Boolean(plan && plan.year === 2027 && plan.status === "approved" && assigned);
}
export function meetingActionPeriod(id: string) { return "meeting-" + id; }
export function validRecording(file: { size: number; type: string }) {
  return file.size > 0 && file.size <= MAX_RECORDING_BYTES && /^audio\/(webm|mp4|mpeg|wav|x-wav|ogg|aac|m4a|x-m4a)(;.*)?$/i.test(file.type);
}
