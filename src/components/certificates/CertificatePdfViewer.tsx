"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { certificateDisplaySize, type CertificateFitMode } from "@/lib/certificates/viewer-fit";

const RENDER_TIMEOUT_MS = 12_000;

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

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
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pinch = useRef({ distance: 0, zoom: 1 });
  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  const blobUrlRef = useRef("");
  const renderTask = useRef<{ cancel: () => void } | null>(null);
  const [blobUrl, setBlobUrl] = useState("");
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<CertificateFitMode>("page");
  const [userZoom, setUserZoom] = useState(1);
  const [box, setBox] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const rect = stage.getBoundingClientRect();
      const style = getComputedStyle(stage);
      const padX = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
      const padY = Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom);
      setBox({
        width: Math.max(0, rect.width - padX),
        height: Math.max(0, rect.height - padY),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const blockPinchScroll = (event: TouchEvent) => {
      if (event.touches.length > 1) event.preventDefault();
    };
    stage.addEventListener("touchmove", blockPinchScroll, { passive: false });
    return () => stage.removeEventListener("touchmove", blockPinchScroll);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const timeout = window.setTimeout(() => {
      if (!cancelled) {
        setStatus("error");
        setError("The preview did not appear. Retry, open the PDF, or download it.");
      }
    }, RENDER_TIMEOUT_MS);
    setStatus("loading");
    setError("");
    void (async () => {
      try {
        const response = await fetch(url, {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        const type = response.headers.get("content-type") || "";
        if (!response.ok || !type.includes("pdf")) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          const signedOut = response.status === 401;
          throw new Error(signedOut ? "Sign in again to open this certificate." : body.error || "This certificate could not be opened.");
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.byteLength < 500) throw new Error("This certificate file was empty.");
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/certificates/pdf.worker.min.mjs";
        const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false });
        const pdf = await task.promise;
        if (cancelled) {
          await pdf.destroy();
          return;
        }
        pdfRef.current?.destroy();
        pdfRef.current = pdf;
        if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
        const objectUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
        blobUrlRef.current = objectUrl;
        setBlobUrl(objectUrl);
        setStatus("ready");
        window.clearTimeout(timeout);
      } catch (reason) {
        if (reason instanceof Error && reason.name === "AbortError") return;
        if (cancelled) return;
        window.clearTimeout(timeout);
        setStatus("error");
        setError(reason instanceof Error ? reason.message : "This certificate could not be opened.");
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [url, attempt]);

  useEffect(() => {
    return () => {
      renderTask.current?.cancel();
      void pdfRef.current?.destroy();
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    };
  }, []);

  useEffect(() => {
    const pdf = pdfRef.current;
    const canvas = canvasRef.current;
    if (status !== "ready" || !pdf || !canvas || box.width < 8 || box.height < 8) return;
    let cancelled = false;
    void (async () => {
      const page = await pdf.getPage(1);
      if (cancelled) return;
      const natural = page.getViewport({ scale: 1 });
      const display = certificateDisplaySize({
        pageWidth: natural.width,
        pageHeight: natural.height,
        viewportWidth: box.width,
        viewportHeight: box.height,
        mode,
        userZoom,
      });
      const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
      const viewport = page.getViewport({ scale: display.scale * pixelRatio });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${display.width}px`;
      canvas.style.height = `${display.height}px`;
      const context = canvas.getContext("2d");
      if (!context) return;
      renderTask.current?.cancel();
      const task = page.render({ canvasContext: context, viewport });
      renderTask.current = task;
      try {
        await task.promise;
      } catch (reason) {
        if (reason instanceof Error && reason.name === "RenderingCancelledException") return;
        if (!cancelled) {
          setStatus("error");
          setError("The certificate could not be drawn. Retry, open the PDF, or download it.");
        }
      }
    })();
    return () => {
      cancelled = true;
      renderTask.current?.cancel();
    };
  }, [status, box, mode, userZoom, attempt]);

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

  function openOriginal() {
    if (!blobUrl) return;
    const opened = window.open(blobUrl, "_blank", "noopener");
    if (!opened) download();
  }

  function printOriginal() {
    if (!blobUrl) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (coarse) {
      void share();
      return;
    }
    const frame = document.createElement("iframe");
    frame.title = "Print certificate";
    frame.src = blobUrl;
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden";
    document.body.appendChild(frame);
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } catch {
        download();
      }
      window.setTimeout(() => frame.remove(), 1500);
    };
  }

  function resetFit(next: CertificateFitMode) {
    setMode(next);
    setUserZoom(1);
  }

  return (
    <div className="cert-pdf" role="dialog" aria-modal="true" aria-label={title}>
      <header className="cert-pdf-bar">
        <button type="button" onClick={onClose}>Back</button>
        <h2>{title}</h2>
        <button type="button" onClick={onClose} autoFocus>Close</button>
      </header>
      <div className="cert-pdf-tools">
        <button type="button" onClick={() => resetFit("page")} aria-label="Fit to page">
          <Icon><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></Icon>
          Fit
        </button>
        <button type="button" onClick={() => resetFit("width")} aria-label="Fit to width">
          <Icon><path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3" /></Icon>
          Width
        </button>
        <button type="button" onClick={() => setUserZoom((value) => Math.max(0.5, Number((value / 1.25).toFixed(3))))} aria-label="Zoom out" disabled={status !== "ready"}>
          <Icon><circle cx="11" cy="11" r="6" /><path d="M20 20l-3.5-3.5M8 11h6" /></Icon>
          Zoom out
        </button>
        <button type="button" onClick={() => setUserZoom((value) => Math.min(4, Number((value * 1.25).toFixed(3))))} aria-label="Zoom in" disabled={status !== "ready"}>
          <Icon><circle cx="11" cy="11" r="6" /><path d="M20 20l-3.5-3.5M11 8v6M8 11h6" /></Icon>
          Zoom in
        </button>
        <button type="button" onClick={download} aria-label="Download" disabled={!blobUrl}>
          <Icon><path d="M12 4v10M8 10l4 4 4-4M5 19h14" /></Icon>
          Download
        </button>
        <button type="button" onClick={() => void share()} aria-label="Share" disabled={!blobUrl}>
          <Icon><path d="M12 4v10M8 8l4-4 4 4M6 14v5h12v-5" /></Icon>
          Share
        </button>
        <button type="button" onClick={printOriginal} aria-label="Print" disabled={!blobUrl}>
          <Icon><path d="M7 8V4h10v4M7 16H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v6H7z" /></Icon>
          Print
        </button>
      </div>
      <div
        className="cert-pdf-stage"
        ref={stageRef}
        onTouchStart={(event) => {
          if (event.touches.length !== 2) return;
          const [a, b] = [event.touches[0], event.touches[1]];
          pinch.current = {
            distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
            zoom: userZoom,
          };
        }}
        onTouchMove={(event) => {
          if (event.touches.length !== 2 || !pinch.current.distance) return;
          const [a, b] = [event.touches[0], event.touches[1]];
          const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
          const next = pinch.current.zoom * (distance / pinch.current.distance);
          setUserZoom(Math.min(4, Math.max(0.5, next)));
        }}
      >
        <div className="cert-pdf-sheet" hidden={status !== "ready"}>
          <canvas ref={canvasRef} aria-label={title} />
        </div>
        {status === "loading" ? <p className="cert-pdf-status" role="status">Opening the certificate.</p> : null}
        {status === "error" ? (
          <div className="cert-pdf-status" role="alert">
            <p>{error}</p>
            <div className="cert-pdf-status-actions">
              <button type="button" onClick={() => setAttempt((value) => value + 1)}>Retry</button>
              <button type="button" onClick={openOriginal} disabled={!blobUrl}>Open PDF</button>
              <button type="button" onClick={download} disabled={!blobUrl}>Download</button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
