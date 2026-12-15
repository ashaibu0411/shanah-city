/**
 * Display title for worship/choir surfaces when plan.title is empty.
 * Never forces "Sunday Service" onto non-Sunday dates.
 */
export function worshipServiceDisplayTitle(input: {
  title?: string | null;
  serviceDate: string;
  serviceType?: string | null;
}): string {
  const titled = input.title?.trim();
  if (titled) return titled;

  const weekday = weekdayName(input.serviceDate);
  const type = (input.serviceType ?? "").trim().toLowerCase();

  if (type === "friday") return "Friday Service";
  if (type === "sunday" || weekday === "Sunday") return "Sunday Service";
  if (type === "special") return `${weekday} Worship`;
  if (weekday) return `${weekday} Worship`;
  return "Worship service";
}

function weekdayName(serviceDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(serviceDate.trim());
  if (!match) return "";
  const date = new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { weekday: "long" });
}
