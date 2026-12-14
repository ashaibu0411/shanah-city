import type { LoveStudioDesign } from "@/lib/couple-love-studio-server";

function Motif({ name, color }: { name: string; color: string }) {
  const common = { viewBox: "0 0 64 64", width: 48, height: 48, "aria-hidden": true as const, fill: "none", stroke: color, strokeWidth: 1.4 };
  if (name === "sun") {
    return (
      <svg {...common}>
        <circle cx="32" cy="32" r="8" />
        <path d="M32 8v8M32 48v8M8 32h8M48 32h8M14 14l6 6M44 44l6 6M50 14l-6 6M20 44l-6 6" />
      </svg>
    );
  }
  if (name === "moon") {
    return (
      <svg {...common}>
        <path d="M36 12a18 18 0 1 0 16 26 14 14 0 1 1-16-26Z" />
        <path d="M14 18l1.2 2.4L18 22l-2.8 1.2L14 26l-1.2-2.8L10 22l2.8-1.6Z" />
      </svg>
    );
  }
  if (name === "ring") {
    return (
      <svg {...common}>
        <circle cx="26" cy="34" r="10" />
        <circle cx="38" cy="34" r="10" />
      </svg>
    );
  }
  if (name === "heart") {
    return (
      <svg {...common}>
        <path d="M32 48s-14-8.4-14-18a8 8 0 0 1 14-4 8 8 0 0 1 14 4c0 9.6-14 18-14 18Z" />
      </svg>
    );
  }
  if (name === "dove") {
    return (
      <svg {...common}>
        <path d="M10 36c10-2 16-10 22-10 4 0 6 2 10 2 6 0 12-6 12-6-4 8-2 14 2 18-8 0-12 4-20 4-8 2-16 0-26-8Z" />
      </svg>
    );
  }
  if (name === "cross") {
    return (
      <svg {...common}>
        <path d="M32 12v40M22 22h20" />
      </svg>
    );
  }
  if (name === "olive" || name === "vine" || name === "wreath" || name === "bloom") {
    return (
      <svg {...common}>
        <path d="M12 40c8-16 14-22 20-22s12 6 20 22" />
        <path d="M24 30c2 4 2 8 0 12M40 30c-2 4-2 8 0 12" />
        <circle cx="32" cy="24" r="3" />
      </svg>
    );
  }
  if (name === "wave") {
    return (
      <svg {...common}>
        <path d="M8 28c6 6 10 6 16 0s10-6 16 0 10 6 16 0" />
        <path d="M8 40c6 6 10 6 16 0s10-6 16 0 10 6 16 0" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M32 46 14 18h36L32 46Z" />
      <path d="M32 18v-6" />
    </svg>
  );
}

export function LoveStudioCard({
  design,
  photoUrl,
  voiceUrl,
}: {
  design: LoveStudioDesign;
  photoUrl?: string | null;
  voiceUrl?: string | null;
}) {
  const font = design.font === "plain" ? "var(--font-couples-ui)" : "var(--font-couples-display)";
  const frame = design.layout === "frame" || design.layout === "seal";
  return (
    <article
      className="mx-auto w-full max-w-md overflow-hidden shadow-[0_12px_40px_rgba(42,26,32,0.12)]"
      style={{ background: design.paper, color: design.ink, borderRadius: design.layout === "ribbon" ? "1.5rem 1.5rem 0.4rem 0.4rem" : "1.25rem" }}
    >
      <div className="px-6 py-7" style={{ outline: frame ? `1px solid ${design.accent}` : undefined, outlineOffset: frame ? "-12px" : undefined, minHeight: "22rem" }}>
        {design.layout === "ribbon" ? (
          <div className="-mx-6 -mt-7 mb-6 px-6 py-3 text-center text-xs font-semibold tracking-[0.18em]" style={{ background: design.accent, color: design.paper }}>
            {design.greeting}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <Motif name={design.motif} color={design.accent} />
            <p className="text-xs font-semibold tracking-[0.16em]" style={{ color: design.accent }}>{design.greeting}</p>
          </div>
        )}
        {design.recipientName ? (
          <p className="mt-4 text-sm" style={{ fontFamily: font }}>For {design.recipientName}</p>
        ) : null}
        {design.layout === "verse" && design.scriptureText ? (
          <p className="mt-5 text-xl leading-snug" style={{ fontFamily: "var(--font-couples-display)" }}>{design.scriptureText}</p>
        ) : null}
        {photoUrl ? (
          // The photograph is fetched through the signed-in media route, not a public file.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt={design.caption || ""} className="mt-5 max-h-56 w-full object-cover" style={{ borderRadius: "0.75rem" }} />
        ) : null}
        {design.caption ? <p className="mt-2 text-sm" style={{ color: design.accent }}>{design.caption}</p> : null}
        <p className="mt-5 text-[1.35rem] leading-relaxed" style={{ fontFamily: font }}>{design.message}</p>
        {design.layout !== "verse" && design.scriptureRef ? (
          <p className="mt-4 text-sm" style={{ color: design.accent }}>
            {design.scriptureText ? `${design.scriptureText} ` : ""}
            {design.scriptureRef}
          </p>
        ) : null}
        {design.layout === "letter" ? <p className="mt-6 text-base" style={{ fontFamily: font }}>{design.closing}</p> : <p className="mt-6 text-sm tracking-wide" style={{ color: design.accent }}>{design.closing}</p>}
        {voiceUrl ? (
          <audio className="mt-5 w-full" controls preload="none" src={voiceUrl}>
            Voice message
          </audio>
        ) : null}
      </div>
    </article>
  );
}
