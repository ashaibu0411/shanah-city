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
  weight: ["600", "700"],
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
}: {
  signedIn: boolean;
  surface: "public" | "app";
}) {
  return (
    <div className={surface === "public" ? "miracle-wall-public" : "miracle-wall-app"}>
      <MiracleWallHero />
      <div
        className={`mx-auto w-full max-w-3xl space-y-6 px-4 pt-10 sm:px-6 lg:max-w-4xl ${
          surface === "app"
            ? "pb-[calc(8.5rem+env(safe-area-inset-bottom))] lg:pb-16"
            : "pb-16"
        }`}
      >
        <header className="space-y-2 border-b border-night-900/10 pb-4 dark:border-white/15">
          <h2 className="font-display text-xl font-semibold text-night-900 dark:text-sand-50">
            Evidence of His Faithfulness
          </h2>
          <p className="text-sm text-night-600 dark:text-sand-300">
            Pray together. Believe together. Celebrate together.
          </p>
          <p className="text-sm text-night-600 dark:text-sand-300">
            New requests are reviewed by Prayer Warriors before anything appears on the public wall.
            Confidential sharing remains pastoral-only.
          </p>
        </header>
        <MiracleWallPublicPanel signedIn={signedIn} />
      </div>
    </div>
  );
}
