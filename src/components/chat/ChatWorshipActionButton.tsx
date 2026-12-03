"use client";

import Link from "next/link";
import { isValidAppNavigationHref, type WorshipChatAction } from "@/lib/worship-chat-links";

export function ChatWorshipActionButton({
  action,
  mine,
}: {
  action: WorshipChatAction;
  mine?: boolean;
  hub?: boolean;
}) {
  if (!isValidAppNavigationHref(action.href)) {
    return null;
  }

  return (
    <Link
      href={action.href}
      onClick={(event) => event.stopPropagation()}
      className={`mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-lg px-3 py-2 text-sm font-semibold normal-case tracking-normal text-white transition active:scale-[0.98] ${
        mine ? "bg-[#10264a]" : "bg-[#365e48]"
      }`}
    >
      {action.label}
    </Link>
  );
}
