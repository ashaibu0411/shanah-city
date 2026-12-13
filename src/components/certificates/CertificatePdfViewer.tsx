"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { CERTIFICATE_SIGN_IN, isProductionVercelHost } from "@/lib/certificates/app-origin";
import { certificateDeniedMessage } from "@/lib/certificates/pdf-response";
import { certificateDisplaySize, type CertificateFitMode } from "@/lib/certificates/viewer-fit";

const RENDER_TIMEOUT_MS = 12_000;

function withPdfQuery(path: string, params: Record<string, string>) {
  const [base, search = ""] = path.split("?");
  const query = new URLSearchParams(search);
  for (const [key, value] of Object.entries(params)) query.set(key, value);
  return `${base}?${query.toString()}`;
}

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
  const fileRef = useRef<File | null>(null);
  const renderTask = useRef<{ cancel: () => void } | null>(null);
  const [fileReady, setFileReady] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [denied, setDenied] = useState<0 | 401 | 403>(0);
  const [offHost, setOffHost] = useState(false);
  const [actionNote, setActionNote] = useState("");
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
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (!cancelled && !settled) {
        setStatus("error");
        setError("The preview did not appear. Retry, open the PDF, or download it.");
      }
    }, RENDER_TIMEOUT_MS);
    setStatus("loading");
    setError("");
    setDenied(0);
    setFileReady(false);
    fileRef.current = null;
    if (isProductionVercelHost(window.location.hostname)) {
      setOffHost(true);
      setStatus("error");
      setDenied(401);
      setError("This page is on a Vercel address, so your shanahcity.org sign-in was not included.");
      window.clearTimeout(timeout);
      return () => {
        cancelled = true;
      };
    }
    setOffHost(false);
    void (async () => {
      try {
        const response = await fetch(url, {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        const type = response.headers.get("content-type") || "";
        if (response.status === 401 || response.status === 403) {
          const failure = new Error(certificateDeniedMessage(response.status));
          (failure as Error & { status?: number }).status = response.status;
          throw failure;
        }
        if (!response.ok || !type.includes("pdf")) {
          throw new Error("This certificate could not be opened.");
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        const header = String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0, bytes[2] ?? 0, bytes[3] ?? 0, bytes[4] ?? 0);
        if (!header.startsWith("%PDF-")) throw new Error("The server did not return a PDF.");
        if (cancelled) return;
        fileRef.current = new File([bytes], filename, { type: "application/pdf" });
        setFileReady(true);
        if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
        const objectUrl = URL.createObjectURL(fileRef.current);
        blobUrlRef.current = objectUrl;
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
        settled = true;
        setStatus("ready");
        window.clearTimeout(timeout);
      } catch (reason) {
        if (reason instanceof Error && reason.name === "AbortError") return;
        if (cancelled) return;
        settled = true;
        window.clearTimeout(timeout);
        const statusCode = reason instanceof Error ? (reason as Error & { status?: number }).status : 0;
        setDenied(statusCode === 401 || statusCode === 403 ? statusCode : 0);
        setStatus("error");
        setError(reason instanceof Error ? reason.message : "This certificate could not be opened.");
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [filename, url, attempt]);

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

  const serverPdf = url.startsWith("/");
  const signInHref = offHost ? CERTIFICATE_SIGN_IN : "/sign-in?next=%2Fadmin%2Fcertificates";

  function rememberReprint() {
    if (!serverPdf || offHost) return;
    void fetch(withPdfQuery(url, { intent: "reprint" }), { credentials: "same-origin", cache: "no-store" }).catch(() => undefined);
  }

  function nativeSheet(file: File) {
    return typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare({ files: [file] }));
  }

  function phoneSheet() {
    const apple = /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    return apple || standalone || window.matchMedia("(pointer: coarse)").matches;
  }

  function saveBlob() {
    const href = blobUrlRef.current;
    if (!href) return false;
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    link.click();
    return true;
  }

  function present(kind: "download" | "save" | "open" | "share" | "print") {
    const file = fileRef.current;
    if (!file) {
      setActionNote("The certificate file is still being prepared in this signed-in session.");
      return;
    }
    rememberReprint();
    const sheet = nativeSheet(file);
    const mobile = phoneSheet();
    if (kind === "download" && !mobile) {
      if (saveBlob()) return;
    }
    if ((kind === "open" || kind === "print") && !mobile) {
      const opened = window.open(blobUrlRef.current, "_blank", "noopener");
      if (!opened) {
        setActionNote("Allow pop-ups, or use Save to Files.");
        return;
      }
      if (kind === "print") {
        let printed = false;
        const print = () => {
          if (printed) return;
          printed = true;
          try {
            opened.focus();
            opened.print();
          } catch {
            setActionNote("The original PDF is open. Choose Print in that window.");
          }
        };
        opened.addEventListener("load", print, { once: true });
        window.setTimeout(print, 800);
      }
      return;
    }
    if (!sheet) {
      if (saveBlob()) {
        setActionNote("The certificate file was saved from this signed-in session.");
        return;
      }
      setActionNote("This browser cannot share the PDF file yet. Use Retry, then Save to Files.");
      return;
    }
    setActionNote(kind === "print"
      ? "Choose Print for AirPrint or Android printing."
      : kind === "share"
        ? "Choose where to send the certificate."
        : "Choose Save to Files.");
    void navigator.share({
      files: [file],
      title: kind === "print" ? "Print certificate" : filename,
    }).catch((reason) => {
      if (reason instanceof Error && reason.name === "AbortError") return;
      setActionNote("The share menu did not finish. Tap Save to Files again.");
    });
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
        <button type="button" onClick={() => present("download")} aria-label="Download certificate" disabled={!fileReady || offHost}>
          <Icon><path d="M12 4v10M8 10l4 4 4-4M5 19h14" /></Icon>
          Download
        </button>
        <button type="button" onClick={() => present("save")} aria-label="Save to Files" disabled={!fileReady || offHost}>
          <Icon><path d="M6 3h9l5 5v13H6zM9 3v5h8M8 17h8" /></Icon>
          Save to Files
        </button>
        <button type="button" onClick={() => present("open")} aria-label="Open original PDF" disabled={!fileReady || offHost}>
          <Icon><path d="M14 4h6v6M20 4l-9 9M6 6H4v14h14v-2" /></Icon>
          Open PDF
        </button>
        <button type="button" onClick={() => present("share")} aria-label="Share certificate" disabled={!fileReady || offHost}>
          <Icon><path d="M12 4v10M8 8l4-4 4 4M6 14v5h12v-5" /></Icon>
          {fileReady ? "Share" : "Preparing"}
        </button>
        <button type="button" onClick={() => present("print")} aria-label="Print certificate" disabled={!fileReady || offHost}>
          <Icon><path d="M7 8V4h10v4M7 16H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v6H7z" /></Icon>
          Print
        </button>
      </div>
      {actionNote ? <p className="cert-pdf-note" role="status">{actionNote}</p> : null}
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
        {status === "loading" ? <p className="cert-pdf-status" role="status">Preparing the original PDF in this signed-in session.</p> : null}
        {status === "error" ? (
          <div className="cert-pdf-status" role="alert">
            <p>{error}</p>
            <div className="cert-pdf-status-actions">
              <button type="button" onClick={() => setAttempt((value) => value + 1)}>Retry</button>
              {denied === 401 || offHost ? <a href={signInHref}>Sign in</a> : null}
              <button type="button" onClick={onClose}>Back</button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
