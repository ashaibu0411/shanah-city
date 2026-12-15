"use client";

import Link from "next/link";

export function CouplesHubGroupHeader({
  onChatClick,
  onInfoClick,
  onManageClick,
  onHubClick,
  hubIsActive,
  showChat,
  showManage,
}: {
  onChatClick?: () => void;
  onInfoClick?: () => void;
  onManageClick?: () => void;
  onHubClick?: () => void;
  hubIsActive?: boolean;
  showChat?: boolean;
  showManage?: boolean;
}) {
  return (
    <header className="couples-hub-group-header">
      <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
        <Link
          href="/groups"
          className="inline-flex min-h-11 min-w-[2.75rem] items-center text-sm font-semibold text-white/90"
        >
          <span aria-hidden>‹</span>
          <span className="ml-1">Groups</span>
        </Link>
        {onHubClick ? (
          <button
            type="button"
            onClick={onHubClick}
            className={`min-h-11 font-[family-name:var(--font-couples-ui)] text-sm font-semibold tracking-tight ${
              hubIsActive ? "text-white" : "text-white/80 underline-offset-2 hover:underline"
            }`}
          >
            Couples Hub
          </button>
        ) : (
          <p className="font-[family-name:var(--font-couples-ui)] text-sm font-semibold tracking-tight text-white">
            Couples Hub
          </p>
        )}
        <div className="flex min-h-11 items-center gap-1">
          {showManage && onManageClick ? (
            <button
              type="button"
              className="min-h-11 rounded-full px-2.5 text-[0.625rem] font-bold uppercase tracking-wide text-white/85 ring-1 ring-white/20"
              onClick={onManageClick}
            >
              Manage
            </button>
          ) : null}
          {onInfoClick ? (
            <button
              type="button"
              aria-label="Group info"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white"
              onClick={onInfoClick}
            >
              i
            </button>
          ) : null}
          {showChat && onChatClick ? (
            <button
              type="button"
              aria-label="Group chat"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white"
              onClick={onChatClick}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden>
                <path
                  d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7A2.5 2.5 0 0 1 16.5 16H11l-4 3v-3H7.5A2.5 2.5 0 0 1 5 13.5v-7Z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          ) : (
            <span className="h-11 w-11" aria-hidden />
          )}
        </div>
      </div>
    </header>
  );
}
