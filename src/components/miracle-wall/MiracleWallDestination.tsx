import { Bodoni_Moda, Great_Vibes } from "next/font/google";
import { MiracleWallPage } from "@/components/miracle-wall/MiracleWallPage";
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
          <a href="#share-request" className="miracle-hero-share">
            Share a prayer request
          </a>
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
  defaultName,
  defaultEmail,
}: {
  signedIn: boolean;
  surface: "public" | "app";
  canModerate?: boolean;
  defaultName?: string;
  defaultEmail?: string;
}) {
  return (
    <div className={surface === "public" ? "miracle-wall-public" : "miracle-wall-app"}>
      <MiracleWallHero />
      <MiracleWallPage
        signedIn={signedIn}
        canModerate={canModerate}
        scriptClass={miracleScript.className}
        editorialClass={miracleEditorial.className}
        defaultName={defaultName}
        defaultEmail={defaultEmail}
      />
    </div>
  );
}
