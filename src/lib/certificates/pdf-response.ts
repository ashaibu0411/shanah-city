import { NextResponse } from "next/server";
import { CERTIFICATE_HOME, CERTIFICATE_SIGN_IN } from "@/lib/certificates/app-origin";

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

export function certificateDeniedMessage(status: number) {
  if (status === 401) return "Sign in again on shanahcity.org to open this certificate.";
  if (status === 403) return "This account does not have permission to open certificates.";
  return "This certificate could not be opened.";
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, (char) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[char] ?? char
  ));
}

export function certificateHtmlResponse(message: string, status: number) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Certificate</title>
</head>
<body style="margin:0;background:#f8f7f4;color:#1c1917;font-family:Georgia,serif;">
  <main style="max-width:28rem;margin:0 auto;padding:32px 20px;">
    <h1 style="font-size:1.4rem;margin:0 0 12px;">Certificate</h1>
    <p style="font-size:1.05rem;line-height:1.45;">${escapeHtml(message)}</p>
    <p style="display:flex;flex-wrap:wrap;gap:12px;">
      <a href="${CERTIFICATE_SIGN_IN}" style="color:#10264a;">Sign in</a>
      <a href="${CERTIFICATE_HOME}" style="color:#10264a;">Back to certificates</a>
    </p>
  </main>
</body>
</html>`;
  return new NextResponse(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export function certificateAccessResponse(request: Request, status: 401 | 403) {
  const message = certificateDeniedMessage(status);
  const accept = request.headers.get("accept") || "";
  if (accept.includes("text/html")) return certificateHtmlResponse(message, status);
  return NextResponse.json({ error: message }, { status });
}

export function certificatePdfResponse(bytes: Uint8Array, filename: string, attachment: boolean, request?: Request) {
  if (!pdfBytesLookValid(bytes)) {
    const message = "The certificate file was empty or was not a PDF.";
    if (request && (request.headers.get("accept") || "").includes("text/html")) {
      return certificateHtmlResponse(message, 422);
    }
    return NextResponse.json({ error: message }, { status: 422 });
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
