import type { Metadata } from "next";
import { ChurchPageIntro } from "@/components/church-site/ChurchSiteFrame";
import { churchPhotos, ministryPhotographs } from "@/lib/church-section-artwork";
import "./ministries.css";

export const metadata: Metadata = {
  title: "Ministries | Shanah City Church",
  description:
    "Find your place at Shanah City through worship, children and teens, young adults, men's and women's ministries, prayer and serving.",
  alternates: { canonical: "https://shanahcity.org/ministries" },
};

function ministryAnchor(title: string) {
  return `ministry-${title.toLowerCase().replace(/\x27/g, "").replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "")}`;
}

export default function MinistriesWebsite() {
  return (
    <main className="church-interior church-ministries">
      <ChurchPageIntro
        eyebrow="Belong. Grow. Serve."
        title="There's a place for you."
        description="Life is better together. Whether you're new to church or ready to take your next step, there's a community waiting to welcome you."
        image={churchPhotos.ministriesIntro.src}
        imagePosition={churchPhotos.ministriesIntro.position}
      />
      <section className="church-section church-ministries-directory" aria-labelledby="ministry-directory-title">
        <div className="church-width">
          <header className="church-ministry-intro">
            <h2 id="ministry-directory-title">Find your community.</h2>
            <p>Our ministries create opportunities for people of all ages to grow in faith and serve with purpose.</p>
          </header>
          <nav className="church-ministry-nav" aria-label="Explore ministries">
            {ministryPhotographs.map((ministry) => (
              <a key={ministry.title} href={`#${ministryAnchor(ministry.title)}`}>{ministry.title}</a>
            ))}
          </nav>
          <div className="church-ministry-directory-grid">
            {ministryPhotographs.map((ministry) => (
              <article key={ministry.title} id={ministryAnchor(ministry.title)} className="church-ministry-entry">
                <div className="church-ministry-artwork">
                  {/* Keep every approved photograph intact, including portrait compositions and artwork. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={ministry.image}
                    alt=""
                    width={ministry.width}
                    height={ministry.height}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div className="church-ministry-copy">
                  <p className="church-ministry-subtitle">{ministry.subtitle}</p>
                  <h3>{ministry.title}</h3>
                  <p>{ministry.body}</p>
                  <a
                    href={`/contact?ministry=${encodeURIComponent(ministry.title)}#contact-form`}
                    aria-label={`Ask about joining ${ministry.title}`}
                    className="church-button church-button-outline"
                  >
                    Ask about joining
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="church-section church-dark church-ministry-connect">
        <div className="church-width">
          <div>
            <h2>Ready to get connected?</h2>
            <p>Tell our team which ministry interests you, or join us in person to meet the Shanah City community.</p>
          </div>
          <div className="church-actions">
            <a href="/contact" className="church-button">Connect With Us</a>
            <a href="/visit" className="church-button church-button-outline">Plan Your Visit</a>
          </div>
        </div>
      </section>
    </main>
  );
}
