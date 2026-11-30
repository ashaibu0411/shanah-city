"use client";

import { useEffect, useState } from "react";
import { Button, Card } from "@/components/ui";
import type { FormNotificationRuleRecord } from "@/lib/form-notification-types";

export function FormNotificationsPanel() {
  const [rules, setRules] = useState<FormNotificationRuleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const response = await fetch("/api/admin/form-notifications");
    const data = await response.json();
    setLoading(false);
    if (response.ok) {
      setRules(data.rules ?? []);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function saveRule(rule: FormNotificationRuleRecord) {
    setMessage(null);
    const response = await fetch("/api/admin/form-notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rule),
    });
    if (response.ok) {
      setMessage("Settings saved.");
      await load();
    } else {
      const data = await response.json();
      setMessage(data.error ?? "Could not save.");
    }
  }

  if (loading) {
    return <p className="text-sm text-night-600">Loading form notification rules…</p>;
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-night-600">
        Configure who receives email, device push, and in-app inbox alerts for each public form. Submissions are always
        saved first; failed delivery can be retried from guest or website inquiry records without duplicating alerts.
      </p>
      {message && <p className="text-sm font-semibold text-night-800">{message}</p>}
      <div className="grid gap-5">
        {rules.map((rule) => (
          <Card key={rule.formType} className="space-y-4 p-5">
            <h3 className="font-display text-lg font-semibold text-night-900">{rule.label}</h3>
            <p className="text-xs text-night-500">Form key: {rule.formType}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={rule.emailEnabled}
                  onChange={(e) =>
                    setRules((rows) =>
                      rows.map((row) =>
                        row.formType === rule.formType
                          ? { ...row, emailEnabled: e.target.checked }
                          : row,
                      ),
                    )
                  }
                />
                Administrative email
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={rule.pushEnabled}
                  onChange={(e) =>
                    setRules((rows) =>
                      rows.map((row) =>
                        row.formType === rule.formType
                          ? { ...row, pushEnabled: e.target.checked }
                          : row,
                      ),
                    )
                  }
                />
                Device push
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={rule.inboxEnabled}
                  onChange={(e) =>
                    setRules((rows) =>
                      rows.map((row) =>
                        row.formType === rule.formType
                          ? { ...row, inboxEnabled: e.target.checked }
                          : row,
                      ),
                    )
                  }
                />
                In-app inbox
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={rule.submitterAckEnabled}
                  onChange={(e) =>
                    setRules((rows) =>
                      rows.map((row) =>
                        row.formType === rule.formType
                          ? { ...row, submitterAckEnabled: e.target.checked }
                          : row,
                      ),
                    )
                  }
                />
                Submitter acknowledgment email
              </label>
            </div>
            <p className="text-xs text-night-600">
              Groups: {rule.recipientGroupIds.join(", ") || "none"} · Admin emails:{" "}
              {rule.extraAdminEmails.join(", ")}
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                const current = rules.find((row) => row.formType === rule.formType);
                if (current) void saveRule(current);
              }}
            >
              Save {rule.label}
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}