"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import type { FastingGuideNotifyKind } from "@/lib/fasting-guide-2026";

type SlotConfig = Record<FastingGuideNotifyKind, boolean>;

export function AdminFastingGuideReminders() {
  const [slots, setSlots] = useState<SlotConfig | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/admin/fasting-guide-reminders")
      .then((r) => r.json())
      .then((data) => {
        if (data.config?.slots) {
          setSlots(data.config.slots);
          setLabels(data.labels ?? {});
        }
      })
      .catch(() => setMessage("Could not load fasting reminder settings."));
  }, []);

  async function save(next: SlotConfig) {
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/admin/fasting-guide-reminders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slots: next }),
    });
    const data = await response.json();
    setBusy(false);
    if (response.ok) {
      setSlots(data.config.slots);
      setMessage("Fasting reminder settings saved.");
    } else {
      setMessage(data.error ?? "Could not save.");
    }
  }

  if (!slots) return null;

  return (
    <Card className="mb-6 space-y-3 p-4">
      <div>
        <h2 className="font-display text-lg font-semibold text-night-900 dark:text-sand-100">
          14-day fasting push reminders
        </h2>
        <p className="mt-1 text-sm text-night-600 dark:text-sand-300">
          Nov 30–Dec 13 · America/Denver. Shift Your Morning (7:55 AM Mon–Fri) uses the existing
          meeting reminder cron and is not listed here.
        </p>
      </div>
      <ul className="space-y-2">
        {(Object.keys(slots) as FastingGuideNotifyKind[]).map((kind) => (
          <li key={kind}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={slots[kind]}
                disabled={busy}
                onChange={(event) => {
                  const next = { ...slots, [kind]: event.target.checked };
                  setSlots(next);
                  void save(next);
                }}
              />
              {labels[kind] ?? kind}
            </label>
          </li>
        ))}
      </ul>
      {message && <p className="text-sm text-night-600 dark:text-sand-300">{message}</p>}
    </Card>
  );
}