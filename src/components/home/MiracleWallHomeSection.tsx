import Link from "next/link";
import { miracleWallClientEnabled } from "@/lib/miracle-wall-feature";

export function MiracleWallHomeSection({ className = "" }: { className?: string }) {
  if (!miracleWallClientEnabled()) return null;

  return (
    <Link
      href="/miracle-wall"
      className={`home-miracle-promo ${className}`.trim()}
      aria-label="God Can Do Anything. Open the Miracle Wall."
    >
      <img src="/home/miracle-wall-flyer.jpg" alt="" />
    </Link>
  );
}
