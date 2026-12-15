"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PublicChrome } from "@/components/design-preview/PublicChrome";

const home = "/design-preview/2027";
const heroPhoto = "/home/about-hero-gathering.jpg";

export function HomePreview() {
  const [face, setFace] = useState<"spartan" | "montserrat">("spartan");
  const [mode, setMode] = useState<"photo" | "video">("photo");
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  return (
    <PublicChrome>
      <section className="dx27-hero" aria-label="Welcome">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="dx27-hero__media" src={heroPhoto} alt="People worshiping together at a Shanah City gathering" />
        <div className="dx27-hero__scrim" />
        <div className="dx27-hero__copy">
          <p className="dx27-kicker">Aurora · Sunday 10:00 AM</p>
          <h1 className={face === "montserrat" ? "is-montserrat" : undefined}>
            Changing lives to higher levels in God.
          </h1>
          <p className="dx27-scripture">Come taste and see that the Lord is good. — Psalms 34:8</p>
          <div className="dx27-actions">
            <Link className="dx27-btn" href={`${home}/visit`} style={{ background: "#fff", color: "#10264a" }}>Plan your visit</Link>
            <Link className="dx27-btn dx27-btn--ghost" href={`${home}#watch`}>Watch</Link>
          </div>
          {mode === "video" ? (
            <p className="dx27-note">
              {reduced
                ? "Reduced motion keeps the still photograph. A muted film would not autoplay."
                : "Video mode is selected. No Shanah City film is in the public library, so the photograph remains. On a phone the same still is the fallback, and the film would be muted."}
            </p>
          ) : null}
        </div>
        <div className="dx27-hero__controls">
          <button type="button" aria-pressed={mode === "photo"} onClick={() => setMode("photo")}>Photograph</button>
          <button type="button" aria-pressed={mode === "video"} onClick={() => setMode("video")}>Muted video</button>
          <button type="button" aria-pressed={face === "spartan"} onClick={() => setFace("spartan")}>League Spartan</button>
          <button type="button" aria-pressed={face === "montserrat"} onClick={() => setFace("montserrat")}>Montserrat</button>
        </div>
      </section>

      <section className="dx27-times" id="times">
        <article>
          <p className="dx27-kicker" style={{ color: "#10264a" }}>Friday</p>
          <hr className="dx27-rule" />
          <h2>7:00 PM</h2>
          <p>Worship service through 9:30 PM</p>
        </article>
        <article>
          <p className="dx27-kicker" style={{ color: "#10264a" }}>Sunday</p>
          <hr className="dx27-rule" />
          <h2>10:00 AM</h2>
          <p>Worship service through 12:30 PM</p>
        </article>
        <article>
          <p className="dx27-kicker" style={{ color: "#10264a" }}>Aurora</p>
          <hr className="dx27-rule" />
          <h2>Come in</h2>
          <p>380 S Potomac Street, Unit 120, Aurora, CO 80012</p>
        </article>
      </section>

      <section className="dx27-split" id="going-home">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/home/home-gallery-20.jpg" alt="The congregation standing in worship at Shanah City" />
        <div className="dx27-split__copy">
          <p className="dx27-kicker">Building campaign</p>
          <h2>We are going home.</h2>
          <p>
            A home for the Aurora congregation. Property photographs, the campaign film, architectural renderings, and a walkthrough will be placed here when the files are ready. Fundraising progress will come from verified Building Fund records. No total is shown until that figure is confirmed for publication.
          </p>
          <div className="dx27-actions">
            <Link className="dx27-btn" href={`${home}/going-home`} style={{ background: "#c9a66b", color: "#10264a" }}>See the campaign</Link>
          </div>
        </div>
      </section>

      <section className="dx27-band dx27-band--white" id="ministries">
        <p className="dx27-kicker" style={{ color: "#10264a" }}>Ministries</p>
        <h2>A place in the house.</h2>
        <article className="dx27-ministry">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/home/home-gallery-13.jpg" alt="Shanah City worship team on stage in matching green and orange garments" />
          <div>
            <h3>Shanah Worship</h3>
            <p>Worship, prayer, and room to encounter God. This is one ministry page, not a grid of identical cards.</p>
            <Link className="dx27-btn" href={`${home}/ministry`} style={{ marginTop: "1.2rem" }}>Open ministry</Link>
          </div>
        </article>
        <article className="dx27-ministry dx27-flip">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/home/home-gallery-18.jpg" alt="Shanah City children’s ministry photograph" />
          <div>
            <h3>Children and teens</h3>
            <p>The same editorial page can carry Kids, Men of Legacy, Women’s Ministry, Young Adults, and Prayer. Each keeps its own photograph.</p>
          </div>
        </article>
      </section>

      <section className="dx27-split" id="watch" style={{ background: "#fff", color: "#161616" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/home/shanah-worship-welcome.jpg" alt="Two worship leaders singing, with the Shanah City mark above them" />
        <div className="dx27-split__copy" style={{ color: "#161616" }}>
          <p className="dx27-kicker" style={{ color: "#10264a" }}>Watch</p>
          <h2 style={{ color: "#161616" }}>The latest gathering.</h2>
          <p style={{ color: "#4a4a4a" }}>
            The public homepage currently leaves this region empty. The preview uses an existing worship photograph until a sermon player is connected to the current media library.
          </p>
          <div className="dx27-actions">
            <Link className="dx27-btn dx27-btn--line" href="/live">Open current media</Link>
          </div>
        </div>
      </section>

      <section className="dx27-band dx27-band--ivory" id="type">
        <p className="dx27-kicker" style={{ color: "#10264a" }}>Headline comparison</p>
        <h2>Same words. Two ExtraBold faces.</h2>
        <div className="dx27-compare">
          <article>
            <h3>League Spartan ExtraBold — recommended</h3>
            <p className="sample spartan">Changing lives to higher levels in God.</p>
          </article>
          <article>
            <h3>Montserrat ExtraBold — alternate</h3>
            <p className="sample montserrat">Changing lives to higher levels in God.</p>
          </article>
        </div>
        <article style={{ marginTop: "2.5rem", maxWidth: "40rem" }}>
          <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 600, color: "#4a4a4a" }}>Cormorant Garamond — scripture only</h3>
          <p className="sample cormorant" style={{ fontFamily: "var(--cormorant)", fontStyle: "italic", fontWeight: 500, fontSize: "clamp(1.6rem, 2.4vw, 2.2rem)", lineHeight: 1.3 }}>
            Come taste and see that the Lord is good.
          </p>
        </article>
        <p className="dx27-lead">
          League Spartan and Figtree stay. Lemon Milk is not used. Montserrat and Cormorant are SIL Open Font License faces loaded only on this preview. Body text is Figtree.
        </p>
      </section>

      <footer className="dx27-footer">
        <div>
          <strong>Shanah City</strong>
          <p>380 S Potomac Street, Unit 120<br />Aurora, CO 80012</p>
          <p>Friday 7:00 PM · Sunday 10:00 AM</p>
        </div>
        <div>
          <p><Link href={`${home}/visit`}>Plan your visit</Link></p>
          <p><Link href={`${home}/ministry`}>Shanah Worship</Link></p>
          <p><Link href={`${home}/going-home`}>We Are Going Home</Link></p>
        </div>
        <div>
          <p><Link href={`${home}/member`}>Member home preview</Link></p>
          <p><Link href={`${home}/sign-in`}>Sign-in preview</Link></p>
          <p>Admin workspaces are not restyled here.</p>
        </div>
      </footer>
    </PublicChrome>
  );
}
