export async function deleteChatMessage(
  scope: { threadId: string } | { groupId: string },
  messageId: string,
  forMe: boolean,
) {
  const response = await fetch("threadId" in scope ? "/api/messages" : "/api/groups/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...scope, action: forMe ? "deleteForMe" : "delete", messageId }),
  });
  if (!response.ok) throw new Error("Couldn’t delete this message. Please try again.");
  return response.json();
}
