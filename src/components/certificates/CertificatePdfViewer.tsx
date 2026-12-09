"use client";

import { useEffect, useRef, useState } from "react";

export function CertificatePdfViewer({
  title,
  url,
  filename,
  onClose,
}: {
  title: string;
  url: string;
  filename: string;
  onClose: () => void;
}) {
  const [blobUrl, setBlobUrl] = useState("");
  const [error, setError] = useState("");
  const [scale, setScale] = useState(1);
  const pinch = useRef({ distance: 0, scale: 1 });
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(url, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const type = response.headers.get("content-type") || "";
        if (!response.ok || !type.includes("pdf")) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error || "This certificate could not be opened.");
        }
        const blob = await response.blob();
        setBlobUrl(URL.createObjectURL(blob));
      })
      .catch((reason: unknown) => {
        if (reason instanceof Error && reason.name === "AbortError") return;
        setError(reason instanceof Error ? reason.message : "This certificate could not be opened.");
      });
    return () => controller.abort();
  }, [url]);

  useEffect(() => {
    return () => {
      if (blobUrl.startsWith("blob:")) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function download() {
    if (!blobUrl) return;
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = filename;
    link.click();
  }

  async function share() {
    if (!blobUrl) return;
    const file = new File([await (await fetch(blobUrl)).blob()], filename, { type: "application/pdf" });
    if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      try {
        await navigator.share({ files: [file], title });
        return;
      } catch (reason) {
        if (reason instanceof Error && reason.name === "AbortError") return;
      }
    }
    download();
  }

  function printDocument() {
    const win = frame.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
      return;
    }
    download();
  }

  return (
    <div className="cert-pdf" role="dialog" aria-modal="true" aria-label={title}>
      <header className="cert-pdf-bar">
        <button type="button" onClick={onClose}>Back</button>
        <h2>{title}</h2>
        <button type="button" onClick={onClose} autoFocus>Close</button>
      </header>
      <div className="cert-pdf-tools">
        <button type="button" onClick={() => setScale(1)}>Fit</button>
        <button type="button" onClick={() => setScale((value) => Math.max(0.8, Number((value - 0.2).toFixed(2))))} aria-label="Zoom out">−</button>
        <button type="button" onClick={() => setScale((value) => Math.min(3, Number((value + 0.2).toFixed(2))))} aria-label="Zoom in">+</button>
        <button type="button" onClick={download} disabled={!blobUrl}>Download</button>
        <button type="button" onClick={() => void share()} disabled={!blobUrl}>Share</button>
        <button type="button" onClick={printDocument} disabled={!blobUrl}>Print</button>
      </div>
      <div
        className="cert-pdf-stage"
        onTouchStart={(event) => {
          if (event.touches.length !== 2) return;
          const [a, b] = [event.touches[0], event.touches[1]];
          pinch.current = { distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), scale };
        }}
        onTouchMove={(event) => {
          if (event.touches.length !== 2 || !pinch.current.distance) return;
          const [a, b] = [event.touches[0], event.touches[1]];
          const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
          setScale(Math.min(3, Math.max(0.8, pinch.current.scale * (distance / pinch.current.distance))));
        }}
      >
        {error ? <p className="cert-pdf-help">{error}</p> : null}
        {blobUrl ? (
          <iframe ref={frame} title={title} src={`${blobUrl}#toolbar=0&navpanes=0&view=FitH`} style={{ width: `${scale * 100}%`, aspectRatio: "11 / 8.5" }} />
        ) : error ? null : (
          <p className="cert-pdf-help">Opening the certificate.</p>
        )}
      </div>
      <p className="cert-pdf-help">Landscape certificates fit the screen width. Pinch or use Zoom, then Print. Back and Close leave the certificate record unchanged.</p>
    </div>
  );
}
