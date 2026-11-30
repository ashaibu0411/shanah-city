"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { messagingUi } from "@/lib/messaging-ui";
import { QUICK_CHAT_EMOJIS } from "@/lib/chat-utils";

type ChatMessageActionSheetProps = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  showQuickReactions?: boolean;
  onQuickReaction?: (emoji: string) => void;
};

export function ChatMessageActionSheet({
  open,
  onClose,
  children,
  showQuickReactions = false,
  onQuickReaction,
}: ChatMessageActionSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
  <>
      <button
        type="button"
        className={`${messagingUi.actionBackdrop} !z-[70]`}
        aria-label="Close message actions"
        onClick={onClose}
      />
      <div
        className="fixed inset-x-0 z-[71] flex flex-col items-stretch px-3"
        style={{
          bottom: 0,
          paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))",
        }}
      >
        {showQuickReactions && onQuickReaction ? (
          <div
            className={`${messagingUi.reactionBar} mb-2 self-center`}
            role="toolbar"
            aria-label="Quick reactions"
          >
            {QUICK_CHAT_EMOJIS.slice(0, 6).map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={messagingUi.reactionEmoji}
                onClick={() => {
                  onClose();
                  onQuickReaction(emoji);
                }}
                aria-label={`React ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        ) : null}
        <div
          ref={panelRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Message actions"
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose();
          }}
          className={`${messagingUi.actionSheet} !relative !left-auto !w-full !max-w-md !translate-x-0 !transform-none self-center max-h-[min(55dvh,28rem)] overflow-y-auto dark:!bg-[var(--color-surface)]`}
        >
          {children}
        </div>
      </div>
    </>,
    document.body,
  );
}