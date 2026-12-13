import { NextResponse } from "next/server";

/** A real PDF starts with %PDF-. HTML and JSON error bodies do not. */
export function pdfBytesLookValid(bytes: Uint8Array) {
  return (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

export function wantsPdfAttachment(url: URL) {
  return url.searchParams.get("download") === "1";
}

/** Reprint history is recorded for an intentional open, print, or download. Preview rendering does not. */
export function wantsReprintAudit(url: URL) {
  return wantsPdfAttachment(url) || url.searchParams.get("intent") === "reprint";
}

export function certificatePdfDisposition(filename: string, attachment: boolean) {
  const cleaned = filename.replace(/[\u0000-\u001f"]/g, "").trim() || "certificate.pdf";
  const ascii = cleaned.replace(/[^\x20-\x7e]/g, "") || "certificate.pdf";
  const kind = attachment ? "attachment" : "inline";
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(cleaned)}`;
}

export function certificatePdfResponse(bytes: Uint8Array, filename: string, attachment: boolean) {
  if (!pdfBytesLookValid(bytes)) {
    return NextResponse.json(
      { error: "The certificate file was empty or was not a PDF." },
      { status: 422 },
    );
  }
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": certificatePdfDisposition(filename, attachment),
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
