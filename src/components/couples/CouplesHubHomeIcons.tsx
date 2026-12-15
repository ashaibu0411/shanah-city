/** Inline SVG icons for Power Couples home (white on gradient cards). */

export function CouplesHomeLockHeartIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M7 11V7a5 5 0 0 1 10 0v4"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M12 15.5c-.8-.9-2.2-.6-2.5.4-.4 1.2 1.1 2.4 2.5 3.4 1.4-1 2.9-2.2 2.5-3.4-.3-1-1.7-1.3-2.5-.4Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CouplesHomeGroupIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="9" cy="8" r="3" stroke="currentColor" strokeWidth="1.75" />
      <circle cx="16.5" cy="9.5" r="2.5" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M4 19c0-2.8 2.2-5 5-5s5 2.2 5 5M13.5 19c0-2 1.5-3.8 3.5-4.2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CouplesHomeArrowIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M9 6l6 6-6 6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const line = {
  fill: "none" as const,
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function CouplesIconCalendar({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <rect x="4" y="5" width="16" height="15" rx="2" {...line} />
      <path d="M8 3.5v3M16 3.5v3M4 10h16" {...line} />
    </svg>
  );
}

export function CouplesIconDateNight({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 20s-6.5-3.8-6.5-8.2A3.7 3.7 0 0 1 12 9a3.7 3.7 0 0 1 6.5 2.8C18.5 16.2 12 20 12 20Z" {...line} />
    </svg>
  );
}

export function CouplesIconLoveNotes({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <rect x="4" y="5" width="16" height="14" rx="2" {...line} />
      <path d="m4 8 8 5 8-5" {...line} />
    </svg>
  );
}

export function CouplesIconDevotional({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v16H7.5A2.5 2.5 0 0 0 5 21.5V5.5Z" {...line} />
      <path d="M5 5.5A2.5 2.5 0 0 1 7.5 3" {...line} />
    </svg>
  );
}

export function CouplesIconStories({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" {...line} />
      <circle cx="9" cy="11" r="2" {...line} />
      <path d="m13 15-2.2-2.2a1 1 0 0 0-1.3 0L6 16M13 12l2 2 3-3" {...line} />
    </svg>
  );
}

export function CouplesIconChallenge({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path d="M8 4h8v3a4 4 0 0 1-8 0V4Z" {...line} />
      <path d="M12 11v9M9 20h6" {...line} />
    </svg>
  );
}

export function CouplesIconMemories({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <rect x="3" y="6" width="18" height="14" rx="2" {...line} />
      <path d="M3 10h18M8 6V4h8v2" {...line} />
    </svg>
  );
}

export function CouplesIconMilestones({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path d="M6 21V5h9l-1.5 3L15 11H6" {...line} />
    </svg>
  );
}

export function CouplesIconStory({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 0-3 3V4Z" {...line} />
      <path d="M9 9h7M9 13h5" {...line} />
    </svg>
  );
}
