import Image from "next/image";
import type { ReactNode } from "react";
import { miracleWallClientEnabled } from "@/lib/miracle-wall-feature";
import { brandLogos, site } from "@/lib/site";
import { ChurchNavigation } from "./ChurchNavigation";

const footerLinks = [
  { label: "About", href: "/about" },
  { label: "Plan a Visit", href: "/visit" },
  { label: "Ministries", href: "/ministries" },
  { label: "Events", href: "/events" },
  { label: "Sermons", href: "/messages" },
  { label: "Watch Live", href: "/watch" },
  { label: "Contact", href: "/contact" },
  ...(miracleWallClientEnabled() ? [{ label: "Miracle Wall", href: "/miracle-wall" }] : []),
  { label: "Download the App", href: "/app" },
  { label: "Giving", href: "/giving" },
  { label: "Building Fund", href: "/building-fund" },
];

export function ChurchSiteFrame({
  children,
  typography,
  headerClassName,
}: {
  children: ReactNode;
  typography: string;
  /** e.g. `church-header--dark` for dark-hero pages (Life.Church-style black bar). */
  headerClassName?: string;
}) {
  const headerDark = headerClassName?.includes("church-header--dark");
  const headerClasses = ["church-header", headerClassName].filter(Boolean).join(" ");

  return <div className={`church-website ${typography}`}>
    <a className="church-skip" href="#church-content">Skip to content</a>
    <header className={headerClasses}>
      <div className="church-header-inner">
        <a href="/" className="church-logo" aria-label="Shanah City Church home">
          <Image className="church-logo-light" src={brandLogos.default} alt="" width={92} height={72} priority />
          <Image className="church-logo-on-dark" src={brandLogos.dark} alt="" width={92} height={72} priority />
        </a>
        <ChurchNavigation headerDark={headerDark} />
      </div>
    </header>
    <div id="church-content" tabIndex={-1}>{children}</div>
    <footer className="church-footer">
      <div className="church-footer-main">
        <div>
          <a href="/" className="church-logo" aria-label="Shanah City Church home">
            <Image className="church-footer-logo-light" src={brandLogos.default} alt="" width={144} height={52} />
            <Image className="church-footer-logo-on-dark" src={brandLogos.dark} alt="" width={144} height={52} />
          </a>
          <p>{site.mission}</p>
        </div>
        <nav aria-label="Footer navigation">
          {footerLinks.map(link => <a key={link.href} href={link.href}>{link.label}</a>)}
        </nav>
        <address>
          <strong>Shanah City Church</strong>
          <a href={site.mapsUrl}>{site.address}</a>
          <span>Sunday worship at 10 AM</span>
          <a href={`mailto:${site.email}`}>{site.email}</a>
          <a href={`tel:${site.phone}`}>{site.phone}</a>
        </address>
      </div>
      <div className="church-footer-bottom">
        <small>© {new Date().getFullYear()} Shanah City Church</small>
        <div>
          <a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/sms-consent">SMS Consent</a>
          <a href="https://shanah-city.vercel.app">Member Sign In</a>
        </div>
        <div>
          <a href={site.social.instagram[0].url}>Instagram</a>
          <a href={site.social.facebook[0].url}>Facebook</a>
          <a href={site.social.youtube}>YouTube</a>
        </div>
      </div>
    </footer>
  </div>;
}

export function ChurchPageIntro({ eyebrow, title, description, image, imagePosition = "center" }: {
  eyebrow: string; title: string; description: string; image: string; imagePosition?: string;
}) {
  return <section className="church-photo-panel church-page-intro">
    <Image src={image} alt="" fill priority sizes="100vw" style={{ objectPosition: imagePosition }} />
    <div className="church-photo-copy">
      <p>{eyebrow}</p>
      <h1>{title}</h1>
      <p className="church-intro-description">{description}</p>
    </div>
  </section>;
}

export function ChurchSectionHeading({ eyebrow, title, description }: {
  eyebrow: string; title: string; description?: string;
}) {
  return <div className="church-section-heading">
    <p>{eyebrow}</p>
    <h2>{title}</h2>
    {description && <p>{description}</p>}
  </div>;
}
