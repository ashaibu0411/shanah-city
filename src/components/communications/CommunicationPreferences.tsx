"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { PREFERENCE_CHANNELS, PREFERENCE_PURPOSES, type PreferenceChannel, type PreferencePurpose } from "@/lib/communications/preferences";

const PURPOSE_LABEL: Record<PreferencePurpose, string> = {
  giving: "Giving acknowledgments",
  kids: "Kids Ministry notices",
  visitor: "Visitor follow-up",
  leadership: "Leadership reminders",
  announcements: "Optional church announcements",
};

const CHANNEL_LABEL: Record<PreferenceChannel, string> = {
  whatsapp: "WhatsApp",
  sms: "SMS",
  email: "Email",
};

export function CommunicationPreferences() {
  const [choices, setChoices] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState("");

  useEffect(() => {
    void fetch("/api/profile/communication-preferences", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => {
        const next: Record<string, boolean> = {};
        for (const row of payload?.choices ?? []) {
          if (row?.enabled) next[`${row.purpose}:${row.channel}`] = true;
        }
        setChoices(next);
      })
      .catch(() => setChoices({}));
  }, []);

  function toggle(purpose: PreferencePurpose, channel: PreferenceChannel) {
    const key = `${purpose}:${channel}`;
    setChoices((current) => ({ ...current, [key]: !current[key] }));
    setMessage("");
  }

  async function save() {
    const body = PREFERENCE_PURPOSES.flatMap((purpose) => PREFERENCE_CHANNELS.map((channel) => ({
      purpose,
      channel,
      enabled: choices[`${purpose}:${channel}`] === true,
    })));
    const response = await fetch("/api/profile/communication-preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ choices: body }),
    });
    setMessage(response.ok ? "Preferences saved. Nothing was sent." : "Unable to save preferences.");
  }

  return (
    <Card>
      <h2 className="font-display text-xl font-semibold text-night-900 dark:text-sand-50">Communication preferences</h2>
      <p className="mt-1 text-sm text-night-600 dark:text-sand-300">The church app stays the default. These choices add a channel. They start off, and SMS consent does not turn on WhatsApp.</p>
      <div className="mt-4 grid gap-4">
        {PREFERENCE_PURPOSES.map((purpose) => (
          <fieldset key={purpose} className="grid gap-2">
            <legend className="text-sm font-semibold text-night-900 dark:text-sand-50">{PURPOSE_LABEL[purpose]}</legend>
            {PREFERENCE_CHANNELS.map((channel) => {
              const key = `${purpose}:${channel}`;
              return (
                <label key={key} className="flex min-h-11 items-center gap-2 text-sm text-night-800 dark:text-sand-100">
                  <input type="checkbox" checked={choices[key] === true} onChange={() => toggle(purpose, channel)} />
                  {CHANNEL_LABEL[channel]}
                </label>
              );
            })}
          </fieldset>
        ))}
      </div>
      <button className="mt-4 min-h-11 rounded-xl bg-[#10264a] px-4 text-sm font-semibold text-[#e7c98a]" type="button" onClick={() => void save()}>Save preferences</button>
      {message ? <p className="mt-2 text-sm text-night-700 dark:text-sand-200">{message}</p> : null}
    </Card>
  );
}
