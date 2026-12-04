"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import type { MarriagePrepNotificationListView } from "@/lib/marriage-prep-notification-types";
import { readJsonResponse } from "@/lib/read-json-response";
import { notifyNotificationsChanged } from "@/lib/use-notifications";

type Props = {
  initialUnreadCount?: number;
  panelLabel?: string;
  buttonLabel?: string;
  defaultOpen?: boolean;
  fixture?: MarriagePrepNotificationListView;
};

function formatWhen(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso;
  }
}

export function MarriagePrepNotificationCenter({
  initialUnreadCount = 0,
  panelLabel = "Your updates",
  buttonLabel = "Updates",
  defaultOpen = false,
  fixture,
}: Props) {
  const titleId = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [data, setData] = useState<MarriagePrepNotificationListView | null>(fixture ?? null);
  const [unread, setUnread] = useState(fixture?.unreadCount ?? initialUnreadCount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mounted, setMounted] = useState(false);

  const load = useCallback(async () => {
    if (fixture) {
      setData(fixture);
      setUnread(fixture.unreadCount);
      return;
    }
    setError("");
    const res = await fetch("/api/marriage/notifications", { cache: "no-store" });
    const body = await readJsonResponse<{ notifications?: MarriagePrepNotificationListView; error?: string }>(
      res,
    );
    if (!res.ok) {
      setError(body.error ?? "Could not load updates.");
      return;
    }
    setData(body.notifications ?? null);
    setUnread(body.notifications?.unreadCount ?? 0);
    notifyNotificationsChanged();
  }, [fixture]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!fixture) setUnread(initialUnreadCount);
  }, [fixture, initialUnreadCount]);

  useEffect(() => {
    if (!open) return;
    void load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function markRead(id: string) {
    if (fixture) return;
    setBusy(true);
    const res = await fetch("/api/marriage/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_read", notificationId: id }),
    });
    setBusy(false);
    if (res.ok) await load();
  }

  async function markAllRead() {
    if (fixture) return;
    setBusy(true);
    const res = await fetch("/api/marriage/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_all_read" }),
    });
    setBusy(false);
    if (res.ok) await load();
  }

  const sheet =
    open && mounted
      ? createPortal(
          <div className="marriage-updates-layer">
            <button
              type="button"
              className="marriage-updates-backdrop"
              aria-label="Close updates"
              onClick={() => setOpen(false)}
            />
            <div
              id="marriage-prep-notifications-panel"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="marriage-updates-sheet"
            >
              <div className="marriage-updates-header">
                <div className="marriage-updates-heading">
                  <h2 id={titleId} className="marriage-updates-title">
                    {panelLabel}
                  </h2>
                  <p className="marriage-updates-count">
                    {unread === 1 ? "1 unread" : `${unread} unread`}
                  </p>
                </div>
                <div className="marriage-updates-header-actions">
                  <button
                    type="button"
                    disabled={busy || unread === 0}
                    onClick={() => void markAllRead()}
                    className="marriage-updates-text-action"
                  >
                    Mark all read
                  </button>
                  <button
                    type="button"
                    className="marriage-updates-close"
                    onClick={() => setOpen(false)}
                    autoFocus
                  >
                    Close
                  </button>
                </div>
              </div>
              {error ? <p className="marriage-updates-error">{error}</p> : null}
              <ul className="marriage-updates-list">
                {(data?.items ?? []).length === 0 ? (
                  <li className="marriage-updates-empty">No updates yet.</li>
                ) : (
                  data!.items.map((item) => (
                    <li
                      key={item.id}
                      className={
                        item.readAt ? "marriage-updates-row is-read" : "marriage-updates-row"
                      }
                    >
                      <p className="marriage-updates-row-title">{item.title}</p>
                      <p className="marriage-updates-row-body">{item.body}</p>
                      <p className="marriage-updates-row-time">{formatWhen(item.createdAt)}</p>
                      <div className="marriage-updates-row-actions">
                        <Link
                          href={item.actionPath}
                          className="marriage-updates-action"
                          onClick={() => {
                            if (!item.readAt) void markRead(item.id);
                            setOpen(false);
                          }}
                        >
                          Open
                        </Link>
                        {!item.readAt ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void markRead(item.id)}
                            className="marriage-updates-action"
                          >
                            Mark read
                          </button>
                        ) : null}
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="marriage-updates-anchor">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="marriage-updates-trigger"
        aria-expanded={open}
        aria-controls="marriage-prep-notifications-panel"
        aria-label={unread > 0 ? `${buttonLabel}, ${unread} unread` : buttonLabel}
      >
        {buttonLabel}
        {unread > 0 ? (
          <span className="marriage-updates-badge">{unread > 9 ? "9+" : unread}</span>
        ) : null}
      </button>
      {sheet}
    </div>
  );
}
