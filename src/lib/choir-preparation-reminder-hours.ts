/** Active member-reminder offsets, gated by individual switches. */
export function activeMemberReminderHours(settings: {
  hoursBeforeRehearsal: number[];
  remindAt48h: boolean;
  remindAt24h: boolean;
  remindAt3h: boolean;
}): number[] {
  const allowed = new Set(settings.hoursBeforeRehearsal);
  const hours: number[] = [];
  if (settings.remindAt48h && allowed.has(48)) hours.push(48);
  if (settings.remindAt24h && allowed.has(24)) hours.push(24);
  if (settings.remindAt3h && allowed.has(3)) hours.push(3);
  for (const hour of settings.hoursBeforeRehearsal) {
    if (hour === 48 || hour === 24 || hour === 3) continue;
    if (!hours.includes(hour)) hours.push(hour);
  }
  return hours;
}
