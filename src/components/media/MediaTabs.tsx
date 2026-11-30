"use client";

import { MEDIA_HUB_TABS } from "@/lib/media-hub-tabs";
import type { MediaTab } from "@/lib/types";

export function MediaTabs({ tab, onChange }: { tab: MediaTab; onChange: (tab: MediaTab) => void }) {
  return (
    <div className="media-segments" role="tablist" aria-label="Media">
      {MEDIA_HUB_TABS.map(({ id, label }, index) => (
        <button
          key={id}
          id={`media-tab-${id}`}
          type="button"
          role="tab"
          aria-selected={tab === id}
          aria-controls="media-panel"
          tabIndex={tab === id ? 0 : -1}
          onClick={() => onChange(id)}
          onKeyDown={(event) => {
            const last = MEDIA_HUB_TABS.length - 1;
            const next = event.key === "Home" ? 0 : event.key === "End" ? last :
              event.key === "ArrowLeft" ? (index + last) % (last + 1) :
              event.key === "ArrowRight" ? (index + 1) % (last + 1) : null;
            if (next === null) return;
            event.preventDefault();
            const nextId = MEDIA_HUB_TABS[next].id;
            onChange(nextId);
            document.getElementById(`media-tab-${nextId}`)?.focus();
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
