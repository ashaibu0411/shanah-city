"use client";

import Link from "next/link";

export function CommunityV8Header({
  query,
  onQueryChange,
}: {
  query: string;
  onQueryChange: (value: string) => void;
}) {
  return (
    <header className="community-v8-header">
      <h1 className="community-v8-title">Community</h1>
      <label className="community-v8-search">
        <span className="sr-only">Search community posts</span>
        <input
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search posts"
          enterKeyHint="search"
        />
      </label>
      <Link href="/messages" className="community-v8-messages" aria-label="Messages">
        <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5 fill-none stroke-current" strokeWidth="1.75">
          <path d="M5 6.5h14v9H8l-3 2.5V6.5Z" strokeLinejoin="round" />
        </svg>
      </Link>
    </header>
  );
}
