import Link from "next/link";
import { miracleWallFlyer } from "@/lib/church-section-artwork";
import { miracleWallClientEnabled } from "@/lib/miracle-wall-feature";

export function MiracleWallHomeSection({ className = "" }: { className?: string }) {
  if (!miracleWallClientEnabled()) return null;

  return (
    <Link
      href="/miracle-wall"
      className={`home-miracle-promo ${className}`.trim()}
      aria-label="God Can Do Anything. Open the Miracle Wall."
    >
      <img src={miracleWallFlyer} alt="" />
    </Link>
  );
}
