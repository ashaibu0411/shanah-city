import type { PremiumHomeV3TileId } from "@/lib/home-premium-v3";

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function PremiumHomeV3TileIcon({
  id,
  className = "h-6 w-6",
}: {
  id: PremiumHomeV3TileId;
  className?: string;
}) {
  const props = { ...stroke, className, viewBox: "0 0 24 24", "aria-hidden": true as const };

  switch (id) {
    case "live":
      return (
        <svg {...props}>
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <path d="m10 10 6 4-6 4v-8Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "groups":
      return (
        <svg {...props}>
          <circle cx="8" cy="9" r="2" />
          <circle cx="16" cy="9" r="2" />
          <path d="M4.2 17.5c.5-2.2 2-3.4 3.8-3.4s3.3 1.2 3.8 3.4" />
          <path d="M13 14.4c.6-1.5 1.8-2.4 3.2-2.4 1.6 0 2.9 1.1 3.4 3" />
        </svg>
      );
    case "messages":
      return (
        <svg {...props}>
          <path d="M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H9l-4 3v-3H5A1.5 1.5 0 0 1 3.5 15V8A1.5 1.5 0 0 1 5 6.5Z" />
        </svg>
      );
    case "connected":
      return (
        <svg {...props}>
          <path d="M16 11c1.66 0 3-1.34 3-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3Z" />
          <path d="M8 11c1.66 0 3-1.34 3-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3Z" />
          <path d="M8 13c-2.67 0-8 1.34-8 4v2h8" />
          <path d="M16 13c-.34 0-.67.02-1 .06 1.17.84 2 2.05 2 3.44V19h6v-2c0-2.66-5.33-4-8-4Z" />
        </svg>
      );
    default:
      return null;
  }
}
