"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const home = "/design-preview/2027";

const menus = [
  {
    id: "visit",
    label: "Visit",
    links: [
      { href: `${home}/visit`, label: "Plan your visit" },
      { href: `${home}#times`, label: "Service times" },
    ],
  },
  {
    id: "watch",
    label: "Watch",
    links: [
      { href: `${home}#watch`, label: "Latest gathering" },
      { href: "/live", label: "Current watch page" },
    ],
  },
  {
    id: "ministries",
    label: "Ministries",
    links: [
      { href: `${home}/ministry`, label: "Shanah Worship" },
      { href: `${home}#ministries`, label: "Find a ministry" },
    ],
  },
  {
    id: "connect",
    label: "Connect",
    links: [
      { href: `${home}/visit`, label: "Plan your visit" },
      { href: "/miracle-wall", label: "Current Miracle Wall" },
    ],
  },
] as const;

export function PublicChrome({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    if (!sheet) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [sheet]);

  return (
    <>
      <div className="dx27-review">
        <span>Design preview. This is not the live website.</span>
        <nav aria-label="Preview pages">
          <Link href={home}>Home</Link>
          <Link href={`${home}/visit`}>Visit</Link>
          <Link href={`${home}/ministry`}>Ministry</Link>
          <Link href={`${home}/going-home`}>Going Home</Link>
          <Link href={`${home}/member`}>Member</Link>
          <Link href={`${home}/sign-in`}>Sign in</Link>
        </nav>
      </div>
      <header className="dx27-header">
        <Link href={home} className="dx27-logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/shanah-city-logo.png" alt="" width={46} height={46} />
          <span>Shanah City</span>
        </Link>
        <ul className="dx27-nav">
          {menus.map((menu) => (
            <li key={menu.id}>
              <button
                type="button"
                aria-expanded={open === menu.id}
                aria-controls={`dx27-${menu.id}`}
                onClick={() => setOpen(open === menu.id ? null : menu.id)}
              >
                {menu.label}
              </button>
              {open === menu.id ? (
                <div className="dx27-drop" id={`dx27-${menu.id}`} role="menu">
                  {menu.links.map((link) => (
                    <Link key={link.href + link.label} href={link.href} role="menuitem" onClick={() => setOpen(null)}>
                      {link.label}
                    </Link>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          <Link className="dx27-give" href={`${home}/going-home`}>Give</Link>
          <button type="button" className="dx27-menu-btn" aria-expanded={sheet} onClick={() => setSheet(true)}>
            Menu
          </button>
        </div>
      </header>
      {sheet ? (
        <div className="dx27-sheet" role="dialog" aria-label="Menu">
          <header>
            <strong>Shanah City</strong>
            <button type="button" onClick={() => setSheet(false)}>Close</button>
          </header>
          <Link href={home} onClick={() => setSheet(false)}>Home</Link>
          <p>Visit</p>
          <Link href={`${home}/visit`} onClick={() => setSheet(false)}>Plan your visit</Link>
          <Link href={`${home}#times`} onClick={() => setSheet(false)}>Service times</Link>
          <p>Watch and ministries</p>
          <Link href={`${home}#watch`} onClick={() => setSheet(false)}>Latest gathering</Link>
          <Link href={`${home}/ministry`} onClick={() => setSheet(false)}>Shanah Worship</Link>
          <Link href={`${home}#ministries`} onClick={() => setSheet(false)}>Find a ministry</Link>
          <p>Campaign</p>
          <Link href={`${home}/going-home`} onClick={() => setSheet(false)}>We Are Going Home</Link>
        </div>
      ) : null}
      {children}
    </>
  );
}
