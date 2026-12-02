import Link from "next/link";
import { Bodoni_Moda, Great_Vibes } from "next/font/google";
import { MiracleWallPublicPanel } from "@/components/miracle-wall/MiracleWallPublicPanel";
import "./miracle-wall-hero.css";

const miracleScript = Great_Vibes({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

const miracleEditorial = Bodoni_Moda({
  weight: "900",
  subsets: ["latin"],
  display: "swap",
});

export function MiracleWallHero() {
  return (
    <section className="miracle-hero" aria-labelledby="miracle-hero-title">
      <div className="miracle-hero-inner">
        <h1 id="miracle-hero-title" className="miracle-hero-title">
          <span className={`miracle-hero-script ${miracleScript.className}`}>God Can Do</span>
          <span className={`miracle-hero-word ${miracleEditorial.className}`}>ANYTHING.</span>
        </h1>
        <p className="miracle-hero-copy">
          No situation is beyond His power.
          <br />
          No prayer is beyond His reach.
        </p>
        <p className="miracle-hero-verse">
          &ldquo;For with God nothing shall be impossible.&rdquo;
          <br />
          — Luke 1:37 (KJV)
        </p>
        <div className="miracle-hero-actions">
          <Link href="/miracle-wall/submit" className="miracle-hero-share">
            Share a prayer request
          </Link>
          <a href="#prayer-wall" className="miracle-hero-read">
            Read the prayer wall
          </a>
        </div>
      </div>
    </section>
  );
}

export function MiracleWallDestination({
  signedIn,
  surface,
  canModerate = false,
}: {
  signedIn: boolean;
  surface: "public" | "app";
  canModerate?: boolean;
}) {
  return (
    <div className={surface === "public" ? "miracle-wall-public" : "miracle-wall-app"}>
      <MiracleWallHero />
      <div
        id="prayer-wall"
        className={`mx-auto w-full max-w-[1100px] space-y-6 px-4 pt-6 sm:px-6 ${
          surface === "app"
            ? "pb-[calc(8.5rem+env(safe-area-inset-bottom))] lg:pb-16"
            : "pb-12"
        }`}
      >
        <header className="space-y-3 border-b border-[#10264a]/10 pb-5 dark:border-white/15">
          <h2 className="font-display text-3xl font-semibold tracking-tight text-[#10264a] sm:text-4xl dark:text-[#f0e8db]">
            Evidence of His Faithfulness
          </h2>
          <p className="max-w-2xl text-base leading-relaxed text-[#10264a]/80 sm:text-lg dark:text-[#f0e8db]">
            Pray together. Believe together. Celebrate together.
          </p>
          <p className="max-w-2xl text-sm leading-relaxed text-[#5c5348] sm:text-base dark:text-[#d9d0c3]">
            New requests are reviewed by Prayer Warriors before anything appears on the public wall.
            Confidential sharing remains pastoral-only.
          </p>
          {canModerate ? (
            <a href="/admin/miracle-wall" className="miracle-btn-primary">
              Review submissions
            </a>
          ) : null}
        </header>
        <MiracleWallPublicPanel signedIn={signedIn} />
      </div>
    </div>
  );
}
