export const BIRTHDAY_PUBLISH_ON = "2027-01-01";

export function birthdayPublishingEnabled(today: string) {
  return today >= BIRTHDAY_PUBLISH_ON;
}

export function validBirthday(month: number, day: number) {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(2024, month - 1, day));
  return probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

/** No celebration is posted. The date only marks when publishing is allowed. */
export function birthdayPublishResult(today: string) {
  if (!birthdayPublishingEnabled(today)) {
    return { published: 0, enabled: false, reason: "disabled_until_2027-01-01" as const };
  }
  return { published: 0, enabled: true, reason: "publisher_not_configured" as const };
}
