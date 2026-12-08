"use client";

import { useEffect, useRef, useState } from "react";

export function FinancePdfViewer({
  title,
  url,
  filename,
  backLabel = "Back",
  onClose,
}: {
  title: string;
  url: string;
  filename: string;
  backLabel?: string;
  onClose: () => void;
}) {
  const [blobUrl, setBlobUrl] = useState("");
  const [error, setError] = useState("");
  const [scale, setScale] = useState(1);
  const pinch = useRef({ distance: 0, scale: 1 });
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const scrollY = window.scrollY;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      window.scrollTo(0, scrollY);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(url, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const type = response.headers.get("content-type") || "";
        if (!response.ok || !type.includes("pdf")) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.error || "This document could not be opened.");
        }
        const blob = await response.blob();
        if (!blob.size) throw new Error("This document was empty.");
        const objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      })
      .catch((reason: unknown) => {
        if (reason instanceof Error && reason.name === "AbortError") return;
        setError(reason instanceof Error ? reason.message : "This document could not be opened.");
      });
    return () => controller.abort();
  }, [url]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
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
    if (!blobUrl) {
      download();
      return;
    }
    const response = await fetch(blobUrl);
    const file = new File([await response.blob()], filename, { type: "application/pdf" });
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
    if (blobUrl) window.open(blobUrl, "_blank", "noopener");
  }

  function fitWidth() {
    setScale(1);
  }

  return (
    <div className="fin-pdf" role="dialog" aria-modal="true" aria-label={title}>
      <header className="fin-pdf-bar">
        <button type="button" className="fin-pdf-back" onClick={onClose}>{backLabel}</button>
        <h2>{title}</h2>
        <button type="button" className="fin-pdf-close" onClick={onClose} autoFocus>Close</button>
      </header>
      <div className="fin-pdf-tools">
        <button type="button" onClick={fitWidth}>Fit width</button>
        <button type="button" onClick={() => setScale((value) => Math.max(0.8, Number((value - 0.2).toFixed(2))))} aria-label="Zoom out">−</button>
        <button type="button" onClick={() => setScale((value) => Math.min(3, Number((value + 0.2).toFixed(2))))} aria-label="Zoom in">+</button>
        <button type="button" onClick={download} disabled={!blobUrl}>Download</button>
        <button type="button" onClick={() => void share()} disabled={!blobUrl}>Share</button>
        <button type="button" onClick={printDocument} disabled={!blobUrl}>Print</button>
      </div>
      <div
        className="fin-pdf-stage"
        onTouchStart={(event) => {
          if (event.touches.length !== 2) return;
          const [a, b] = [event.touches[0], event.touches[1]];
          pinch.current = {
            distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
            scale,
          };
        }}
        onTouchMove={(event) => {
          if (event.touches.length !== 2 || !pinch.current.distance) return;
          const [a, b] = [event.touches[0], event.touches[1]];
          const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
          const next = pinch.current.scale * (distance / pinch.current.distance);
          setScale(Math.min(3, Math.max(0.8, next)));
        }}
      >
        {error ? (
          <div className="fin-pdf-fallback">
            <p>{error}</p>
            <p>Use Back or Close to return to Finance. Nothing else on this page has changed.</p>
          </div>
        ) : blobUrl ? (
          <iframe
            ref={frame}
            title={title}
            src={`${blobUrl}#toolbar=0&navpanes=0&view=FitH`}
            style={{ width: `${scale * 100}%`, height: `${Math.max(100, scale * 100)}%` }}
          />
        ) : (
          <p className="fin-pdf-fallback">Opening the document.</p>
        )}
      </div>
      <p className="fin-pdf-help">If the document does not appear, use Download. Back and Close return to the report you were viewing.</p>
    </div>
  );
}
