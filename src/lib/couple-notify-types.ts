export const COUPLE_NOTIFY_CATEGORIES = [
  { id: "loveNotes", label: "Love Notes and replies", hint: "A new note or a reply. The words stay inside the app.", optional: false },
  { id: "calendar", label: "Shared calendar", hint: "New, changed, cancelled, and reminder alerts. Details stay off the lock screen.", optional: false },
  { id: "games", label: "Games", hint: "Invitations, your turn, and when a result is ready.", optional: false },
  { id: "dailyInvite", label: "Daily Love Challenge invitations", hint: "When your spouse invites you to today's practice.", optional: false },
  { id: "dailyReminder", label: "Daily practice reminder", hint: "Also requires the reminder switch on Daily. Off there means no reminder.", optional: true },
  { id: "dateNight", label: "Date night", hint: "Invitations, acceptance, and a reminder before a planned date.", optional: false },
  { id: "memories", label: "Shared memories", hint: "When your spouse adds a memory you can both see.", optional: false },
  { id: "checkIn", label: "Marriage check-in", hint: "Only when your spouse chooses to share a reflection.", optional: false },
  { id: "goals", label: "Shared goals", hint: "Invitations to share a goal, and milestone reminders you turned on.", optional: false },
  { id: "prayer", label: "Shared prayers", hint: "Only prayers marked for both of you. Personal prayers stay silent.", optional: false },
  { id: "gratitude", label: "Shared gratitude", hint: "Only entries your spouse marks as shared.", optional: false },
  { id: "anniversary", label: "Anniversary reminders", hint: "Only dates where you turned a reminder on.", optional: true },
  { id: "devotionReminder", label: "Marriage devotional reminder", hint: "Optional. Nothing is sent until you turn this on, and only when a devotional is published.", optional: true },
  { id: "academy", label: "Marriage Academy", hint: "An invitation to learn together, and a note when a shared assignment is offered. Lesson reflections stay private.", optional: false },
  { id: "stories", label: "Our Love Stories", hint: "Spouse approval, publication, an encouraging comment, and a spotlight invitation. Reactions stay inside the app.", optional: false },
] as const;

export type CoupleNotifyCategory = (typeof COUPLE_NOTIFY_CATEGORIES)[number]["id"];

export function describeProviderStatus(status: string) {
  switch (status) {
    case "accepted":
      return "The push service accepted the alert. That does not mean the phone displayed it.";
    case "rejected":
      return "The push service rejected the alert.";
    case "expired":
      return "The phone registration expired. Repair registration on this device.";
    case "not-configured":
      return "This server is not ready to send phone alerts.";
    case "skipped-no-device":
      return "No registered phone was found for this account.";
    case "skipped-pref":
      return "Device alerts are turned off, or the main Shanah City phone switch is off.";
    case "skipped-category":
      return "This kind of alert is turned off in your preferences.";
    case "quiet-hours":
      return "Quiet hours kept this off the lock screen. It can still appear inside the app.";
    case "duplicate":
      return "This alert was already recorded, so it was not sent again.";
    case "opened":
      return "A Couples Hub alert was opened on this account.";
    case "failed":
      return "The send did not complete.";
    default:
      return "No phone delivery has been recorded yet.";
  }
}
