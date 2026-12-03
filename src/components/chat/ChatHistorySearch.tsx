"use client";

import { useState } from "react";
import { scrollToChatMessage } from "@/lib/chat-reply-utils";

export function ChatHistorySearch({ messages, onClose }: {
  messages: ReadonlyArray<{ id: string; content: string; attachmentName?: string | null; deletedAt?: string | null }>;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLocaleLowerCase();
  const results = term ? messages.filter((message) => !message.deletedAt &&
    [message.content, message.attachmentName].some((value) => value?.toLocaleLowerCase().includes(term))).slice(-20).reverse() : [];

  return (
    <div className="messaging-history-search">
      <div className="flex gap-2">
        <input type="search" autoFocus value={query} onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}
          aria-label="Search this conversation" placeholder="Search this conversation" />
        <button type="button" className="px-2 text-sm" onClick={onClose}>Close</button>
      </div>
      {term && (results.length ? (
        <ul className="max-h-44 overflow-y-auto">
          {results.map(({ id, content, attachmentName }) => (
            <li key={id}>
              <button className="w-full truncate px-2 py-2 text-left text-sm hover:bg-black/5 dark:hover:bg-white/10" type="button"
                onClick={() => { onClose(); requestAnimationFrame(() => scrollToChatMessage(id)); }}>
                {content || attachmentName}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="px-2 py-2 text-sm" role="status">No matching messages</p>)}
    </div>
  );
}
