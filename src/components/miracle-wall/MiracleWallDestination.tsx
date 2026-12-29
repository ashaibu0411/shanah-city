import { MiracleWallPage } from "@/components/miracle-wall/MiracleWallPage";
import "./miracle-wall-hero.css";

export function MiracleWallHero() {
  return (
    <section className="miracle-hero" aria-labelledby="miracle-hero-title">
      <link rel="preload" as="font" type="font/woff2" href="/fonts/shanah/great-vibes-latin.woff2" crossOrigin="anonymous" />
      <link rel="preload" as="font" type="font/woff2" href="/fonts/shanah/bodoni-moda-latin.woff2" crossOrigin="anonymous" />
      <div className="miracle-hero-inner">
        <h1 id="miracle-hero-title" className="miracle-hero-title">
          <span className="miracle-hero-script shanah-miracle-script-font">God Can Do</span>
          <span className="miracle-hero-word shanah-miracle-editorial-font">ANYTHING.</span>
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
        scriptClass="shanah-miracle-script-font"
        editorialClass="shanah-miracle-editorial-font"
        defaultName={defaultName}
        defaultEmail={defaultEmail}
      />
    </div>
  );
}

