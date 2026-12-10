import { churchContactResponse } from "@/lib/communications/church-contact-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return churchContactResponse(request);
}
