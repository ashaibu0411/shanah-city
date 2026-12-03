"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import "./about-flip.css";

const NAVY = "#10264a";
const CREAM = "#faf7f2";
const IVORY = "#faf7f2";
const TERRACOTTA = "#c45d3e";

export function AboutFlipGrid({ children }: { children: ReactNode }) {
  return (
    <ul className="mt-5 grid grid-cols-2 items-stretch gap-2.5 sm:mt-7 md:grid-cols-3 md:gap-3 xl:grid-cols-4">
      {children}
    </ul>
  );
}

function RotateIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M16.2 8.2A6.2 6.2 0 1 0 16.5 12" strokeLinecap="round" />
      <path d="M16.4 4.8v3.6H12.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AboutFlipCard({
  tone,
  number,
  title,
  explanation,
  footer,
}: {
  tone: "values" | "beliefs";
  number: string;
  title: string;
  explanation: ReactNode;
  footer?: ReactNode;
}) {
  const titleId = useId();
  const [flipped, setFlipped] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const [expandedHeight, setExpandedHeight] = useState<number | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLButtonElement>(null);
  const returnRef = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) {
      moved.current = true;
      return;
    }
    if (flipped) returnRef.current?.focus();
    else frontRef.current?.focus();
  }, [flipped]);

  useLayoutEffect(() => {
    if (!flipped || expanded) return;
    const body = bodyRef.current;
    if (!body) return;
    setOverflows(body.scrollHeight > body.clientHeight + 2);
  }, [flipped, expanded, title]);

  function flip() {
    setFlipped((current) => {
      if (current) {
        setExpanded(false);
        setExpandedHeight(null);
      }
      return !current;
    });
  }

  function readInFull(event: { stopPropagation: () => void }) {
    event.stopPropagation();
    const body = bodyRef.current;
    const card = cardRef.current;
    if (!body || !card) return;
    const extra = Math.max(0, body.scrollHeight - body.clientHeight);
    setExpandedHeight(Math.ceil(card.getBoundingClientRect().height + extra + 12));
    setExpanded(true);
    setOverflows(false);
  }

  const creamFace = tone === "values";
  const frontStyle = creamFace
    ? { background: CREAM, color: NAVY, borderColor: "rgba(16,38,74,0.14)" }
    : { background: NAVY, color: IVORY, borderColor: "rgba(250,247,242,0.22)" };
  const backStyle = creamFace
    ? { background: NAVY, color: IVORY, borderColor: "rgba(250,247,242,0.22)" }
    : { background: CREAM, color: NAVY, borderColor: "rgba(16,38,74,0.14)" };
  const numberColor = creamFace ? TERRACOTTA : IVORY;
  const linkTone = creamFace ? "text-[#f3d2c4]" : "text-[#a94b30]";

  return (
    <div
      ref={cardRef}
      className={`about-flip relative h-full min-h-[12.75rem] ${flipped ? "is-flipped" : ""}`}
      style={expanded && expandedHeight ? { minHeight: expandedHeight } : undefined}
    >
      <div className="invisible px-3 pb-3 pt-3" aria-hidden>
        <div className="font-display text-[1.65rem] leading-none">{number}</div>
        <div className="mt-3 text-[0.95rem] font-extrabold leading-snug">{title}</div>
        <div className="mt-3 text-[11px]">Tap to explore</div>
      </div>
      <div className="about-flip-scene absolute inset-0">
        <div className="about-flip-inner">
          <div className="about-flip-face about-flip-front overflow-hidden rounded-xl border" style={frontStyle} inert={flipped} aria-hidden={flipped}>
            <button
              ref={frontRef}
              type="button"
              className="flex h-full min-h-11 w-full flex-col items-start px-3 pb-3 pt-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{ outlineColor: creamFace ? TERRACOTTA : IVORY }}
              aria-expanded={flipped}
              onClick={flip}
            >
              <span className="font-display text-[1.65rem] leading-none" style={{ color: numberColor }}>{number}</span>
              <span className="mt-3 text-[0.95rem] font-extrabold leading-snug">{title}</span>
              <span className="mt-auto flex items-center gap-1.5 pt-3 text-[11px] font-semibold tracking-wide opacity-75">
                <RotateIcon />
                Tap to explore
              </span>
            </button>
          </div>
          <div
            className="about-flip-face about-flip-back overflow-hidden rounded-xl border"
            style={backStyle}
            inert={!flipped}
            aria-hidden={!flipped}
            onClick={flip}
          >
            <div className="flex h-full min-h-0 flex-col px-3 pb-3 pt-3">
              <h3 id={titleId} className="text-[0.95rem] font-extrabold leading-snug">{title}</h3>
              <div
                ref={bodyRef}
                className={expanded ? "mt-2 text-[13px] leading-5" : "mt-2 min-h-0 flex-1 overflow-hidden text-[13px] leading-5"}
              >
                {explanation}
              </div>
              {footer ? <div className={`mt-2 shrink-0 text-[13px] leading-5 ${linkTone}`}>{footer}</div> : null}
              <div className="mt-2 flex shrink-0 items-center justify-between gap-2">
                {overflows && !expanded ? (
                  <button
                    type="button"
                    className="min-h-11 text-left text-[12px] font-bold underline underline-offset-2"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={readInFull}
                  >
                    Read in full
                  </button>
                ) : <span />}
                <button
                  ref={returnRef}
                  type="button"
                  className="min-h-11 text-[12px] font-bold underline underline-offset-2"
                  onClick={(event) => {
                    event.stopPropagation();
                    flip();
                  }}
                >
                  Tap to return
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
