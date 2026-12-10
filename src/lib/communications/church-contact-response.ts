import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildChurchContactVcard, CHURCH_DIGITAL_CONTACT } from "@/lib/communications/church-contact";

export function churchContactResponse(request?: Request) {
  const photo = readFileSync(join(process.cwd(), "public", "shanah-city-logo.png")).toString("base64");
  const body = buildChurchContactVcard(photo);
  const apple = /iPhone|iPad|iPod/i.test(request?.headers.get("user-agent") ?? "");
  const disposition = apple ? "inline" : "attachment";
  return new Response(body, {
    headers: {
      "Content-Type": "text/vcard",
      "Content-Disposition": `${disposition}; filename="${CHURCH_DIGITAL_CONTACT.fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Length": String(Buffer.byteLength(body)),
    },
  });
}
