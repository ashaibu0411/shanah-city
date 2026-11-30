"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";

type Point = { x: number; y: number };

export function ChatImageViewer({ src, name, onClose }: { src: string; name: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const points = useRef(new Map<number, Point>());
  const pinch = useRef<{ distance: number; scale: number } | null>(null);
  const start = useRef<Point | null>(null);
  const offset = useRef<Point>({ x: 0, y: 0 });
  const [position, setPosition] = useState(offset.current);
  const [scale, setScale] = useState(1);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, retry] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  function move(event: PointerEvent<HTMLDivElement>) {
    const previous = points.current.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    points.current.set(event.pointerId, next);
    const [a, b] = points.current.values();
    if (a && b) {
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      pinch.current ??= { distance: Math.max(distance, 1), scale };
      const zoom = Math.min(5, Math.max(1, pinch.current.scale * distance / pinch.current.distance));
      setScale(zoom);
      if (zoom === 1) {
        offset.current = { x: 0, y: 0 };
        setPosition(offset.current);
      }
    } else if (scale > 1) {
      const bound = Math.max(event.currentTarget.clientWidth, event.currentTarget.clientHeight) * (scale - 1) / 2;
      const clamp = (value: number) => Math.max(-bound, Math.min(bound, value));
      offset.current = { x: clamp(offset.current.x + next.x - previous.x), y: clamp(offset.current.y + next.y - previous.y) };
      setPosition(offset.current);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Shared picture"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-screen max-w-none overflow-hidden bg-night-900 text-sand-50 backdrop:bg-night-900"
    >
      <button
        type="button"
        autoFocus
        aria-label="Close picture"
        onClick={onClose}
        className="absolute right-4 z-10 grid size-11 place-items-center rounded-full bg-night-900/90 text-3xl ring-1 ring-white/40 focus-visible:outline focus-visible:outline-2"
        style={{ top: "max(1rem, env(safe-area-inset-top))" }}
      >
        ×
      </button>
      <div
        className="grid h-full w-full touch-none place-items-center overflow-hidden"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          points.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          start.current = points.current.size === 1 && scale === 1 ? { x: event.clientX, y: event.clientY } : null;
        }}
        onPointerMove={move}
        onPointerUp={(event) => {
          points.current.delete(event.pointerId);
          pinch.current = null;
          const point = start.current;
          start.current = null;
          if (point && Math.abs(event.clientY - point.y) > 90 && Math.abs(event.clientY - point.y) > Math.abs(event.clientX - point.x)) onClose();
        }}
        onPointerCancel={(event) => {
          points.current.delete(event.pointerId);
          start.current = null;
          pinch.current = null;
        }}
      >
        {state !== "error" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={attempt} src={src} alt={name} draggable={false}
            onLoad={() => setState("ready")} onError={() => setState("error")}
            className={`max-h-[100dvh] max-w-full select-none object-contain ${state === "loading" ? "invisible" : ""}`}
            style={{ transform: `translate(${position.x}px, ${position.y}px) scale(${scale})` }}
          />
        )}
        {state === "loading" && <p role="status" className="absolute">Loading picture…</p>}
      </div>
      {state === "error" && (
        <div className="absolute inset-x-4 top-1/2 text-center" role="status">
          <p>Couldn’t open this picture.</p>
          <button type="button" className="mt-3 min-h-11 rounded-full border border-white/40 px-4"
            onClick={() => { setState("loading"); retry(attempt + 1); }}>
            Try again
          </button>
        </div>
      )}
    </dialog>
  );
}
