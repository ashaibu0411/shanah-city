type DeviceRegistration = {
  platform?: string;
  updatedAt?: string;
  createdAt?: string;
};

function registrationTime(record: DeviceRegistration) {
  const parsed = Date.parse(record.updatedAt || record.createdAt || "");
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Choose registrations that still look current.
 * Older rows stay stored. They are skipped only when a newer registration
 * exists for the same user and platform.
 */
export function selectCurrentDeviceRegistrations<T extends DeviceRegistration>(
  records: T[],
  windowDays: number,
  now: Date,
) {
  const groups = new Map<string, T[]>();
  for (const record of records) {
    const platform = record.platform || "web";
    const list = groups.get(platform) ?? [];
    list.push(record);
    groups.set(platform, list);
  }
  const cutoff = now.getTime() - windowDays * 24 * 60 * 60 * 1000;
  const selected: T[] = [];
  for (const group of groups.values()) {
    const fresh = group.filter(record => registrationTime(record) >= cutoff);
    if (fresh.length) {
      selected.push(...fresh);
      continue;
    }
    const newest = [...group].sort((a, b) => registrationTime(b) - registrationTime(a))[0];
    if (newest) selected.push(newest);
  }
  return selected;
}
