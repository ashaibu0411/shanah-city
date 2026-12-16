/** Cron runs every 15 minutes — accept within ~20 minutes of the target offset. */
export const CHOIR_PREPARATION_REMINDER_WINDOW_HOURS = 20 / 60;

/**
 * Quiet hours are 21:00–08:00 America/Denver (~11h). When a target offset lands
 * inside quiet hours we skip without claiming; after quiet ends we still deliver
 * until this catch-up lag is exceeded (still before rehearsal).
 */
export const CHOIR_PREPARATION_QUIET_CATCHUP_HOURS = 11;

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

export function withinChoirPreparationReminderWindow(
  hoursUntil: number,
  targetHours: number,
  windowHours = CHOIR_PREPARATION_REMINDER_WINDOW_HOURS,
) {
  return Math.abs(hoursUntil - targetHours) <= windowHours;
}

/**
 * True when the reminder should fire now: on-window, or catch-up after a quiet-hour
 * deferral (target offset already passed, rehearsal still ahead, not yet claimed).
 */
export function isChoirPreparationReminderDue(
  hoursUntil: number,
  targetHours: number,
  options?: { windowHours?: number; quietCatchupHours?: number },
) {
  if (hoursUntil <= 0) return false;
  const windowHours = options?.windowHours ?? CHOIR_PREPARATION_REMINDER_WINDOW_HOURS;
  const quietCatchupHours = options?.quietCatchupHours ?? CHOIR_PREPARATION_QUIET_CATCHUP_HOURS;
  if (withinChoirPreparationReminderWindow(hoursUntil, targetHours, windowHours)) return true;
  const lag = targetHours - hoursUntil;
  return lag > 0 && lag <= quietCatchupHours;
}
