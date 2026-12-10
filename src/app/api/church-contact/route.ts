export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Older buttons used this path. Send them to the .vcf address phones can import. */
export function GET(request: Request) {
  return Response.redirect(new URL("/church-contact.vcf", request.url), 307);
}
