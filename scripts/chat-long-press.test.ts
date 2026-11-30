import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const bubble = readFileSync("src/components/chat/ChatMessageBubble.tsx", "utf8");
const hook = readFileSync("src/hooks/useChatBubbleLongPress.ts", "utf8");
const sheet = readFileSync("src/components/chat/ChatMessageActionSheet.tsx", "utf8");

assert.match(hook, /CHAT_LONG_PRESS_MS = 500/);
assert.match(hook, /MOVE_TOLERANCE_PX/);
assert.match(hook, /data-chat-message-actions-trigger/);
assert.match(hook, /pointerType === "mouse"/);
assert.match(bubble, /useChatBubbleLongPress/);
assert.match(bubble, /data-chat-message-actions-trigger/);
assert.match(bubble, /min-h-11|h-11 w-11/);
assert.match(bubble, /ChatMessageActionSheet/);
assert.doesNotMatch(bubble, /data-chat-message-menu/);
assert.doesNotMatch(bubble, /hasActions && !hub/);
assert.match(bubble, /WebkitTouchCallout/);
assert.match(sheet, /createPortal/);
assert.match(sheet, /messagingUi\.actionSheet/);

console.log("chat long-press mobile guards OK");