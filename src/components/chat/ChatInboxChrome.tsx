"use client";

import { messagingUi, type InboxFilter } from "@/lib/messaging-ui";

type ChatInboxChromeProps = {
  search: string;
  onSearchChange: (value: string) => void;
  filter: InboxFilter;
  onFilterChange: (filter: InboxFilter) => void;
  unreadCount: number;
  onNewMessage: () => void;
  onToggleOptions: () => void;
  optionsOpen: boolean;
};

const FILTERS: Array<{ id: InboxFilter; label: string; badge?: number }> = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "groups", label: "Groups" },
];

export function ChatInboxChrome({
  search,
  onSearchChange,
  filter,
  onFilterChange,
  unreadCount,
  onNewMessage,
  onToggleOptions,
  optionsOpen,
}: ChatInboxChromeProps) {
  return (
    <div className={messagingUi.inboxHeader}>
      <div className={messagingUi.inboxTitleRow}>
        <h1 className={messagingUi.inboxTitle}>Chats</h1>
        <button type="button" className={messagingUi.inboxIconBtn} onClick={onNewMessage} aria-label="New message">
          <svg className={messagingUi.inboxIconGlyph} viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M21 15a4 4 0 0 1-4 4H7l-4 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v8Z"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            <path d="M12 8v8M8 12h8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          </svg>
        </button>
        <button type="button" className={messagingUi.inboxIconBtn} onClick={onToggleOptions} aria-label="Chat directory options" aria-expanded={optionsOpen}>
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <circle cx="12" cy="5" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="12" cy="19" r="1.5" />
          </svg>
        </button>
      </div>

      <div className={messagingUi.searchWrap}>
        <svg className={messagingUi.searchIcon} viewBox="0 0 20 20" fill="currentColor" aria-hidden>
          <path
            fillRule="evenodd"
            d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
            clipRule="evenodd"
          />
        </svg>
        <input
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search chats or people"
          aria-label="Search chats or people"
          className={messagingUi.searchInput}
        />
        {search.trim() ? (
          <button
            type="button"
            className={messagingUi.searchClear}
            aria-label="Clear search"
            onClick={() => onSearchChange("")}
          >
            ×
          </button>
        ) : null}
      </div>

      <div className={messagingUi.filterTrack} role="group" aria-label="Inbox filters">
        {FILTERS.map((item) => {
          const badge = item.id === "unread" && unreadCount > 0 ? unreadCount : undefined;
          const active = filter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              className={active ? messagingUi.filterPillActive : messagingUi.filterPill}
              onClick={() => onFilterChange(item.id)}
            >
              {item.label}
              {badge ? <span className={messagingUi.rowBadge}>{badge > 99 ? "99+" : badge}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
