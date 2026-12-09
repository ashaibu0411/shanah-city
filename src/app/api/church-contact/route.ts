import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildChurchContactVcard } from "@/lib/communications/church-contact";

export const runtime = "nodejs";

export function GET() {
  const photo = readFileSync(join(process.cwd(), "public", "shanah-city-logo.png")).toString("base64");
  return new Response(buildChurchContactVcard(photo), {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": 'inline; filename="SHANAH-CITY.vcf"',
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
