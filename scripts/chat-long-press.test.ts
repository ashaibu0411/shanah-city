import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const bubble = readFileSync("src/components/chat/ChatMessageBubble.tsx", "utf8");
const hook = readFileSync("src/hooks/useChatBubbleLongPress.ts", "utf8");

assert.match(hook, /CHAT_LONG_PRESS_MS = 500/);
assert.match(hook, /MOVE_TOLERANCE_PX/);
assert.match(hook, /data-chat-picture-open/);
assert.match(bubble, /useChatBubbleLongPress/);
assert.match(bubble, /data-chat-message-menu/);
assert.doesNotMatch(bubble, /hasActions && !hub/);
assert.match(bubble, /WebkitTouchCallout/);

console.log("chat long-press mobile guards OK");