"use client";

import { useRef, useState } from "react";
import { miracleWallClientEnabled } from "@/lib/miracle-wall-feature";

const links = [
  { label: "About", href: "/about" },
  { label: "Visit", href: "/visit" },
  { label: "Events", href: "/events" },
  {
    label: "Connect",
    children: [
      { label: "Ministries", href: "/ministries" },
      { label: "Contact", href: "/contact" },
      ...(miracleWallClientEnabled()
        ? [{ label: "Miracle Wall", href: "/miracle-wall" }]
        : []),
      { label: "Download the App", href: "/app" },
    ],
  },
  {
    label: "Watch",
    children: [
      { label: "Watch Live", href: "/watch" },
      { label: "Sermons", href: "/messages" },
    ],
  },
  {
    label: "Resources",
    children: [
      { label: "Ministries", href: "/ministries" },
      { label: "Sermons", href: "/messages" },
      { label: "Giving", href: "/giving" },
      { label: "Building Fund", href: "/building-fund" },
      { label: "Download the App", href: "/app" },
    ],
  },
  { label: "Contact", href: "/contact" },
];

function NavigationLinks({ hover = false }: { hover?: boolean }) {
  return links.map(item => "href" in item
    ? <a key={item.label} href={item.href}>{item.label}</a>
    : <details key={item.label} name={hover ? "church-desktop-navigation" : "church-mobile-navigation"}
      onPointerEnter={event => {
        if (hover && event.pointerType === "mouse") event.currentTarget.open = true;
      }}
      onPointerLeave={event => {
        if (hover && event.pointerType === "mouse" && !event.currentTarget.contains(document.activeElement)) {
          event.currentTarget.open = false;
        }
      }}
      onBlur={event => {
        if (hover && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onClick={event => {
        if (hover && event.detail && event.target instanceof Element && event.target.closest("summary") && event.currentTarget.matches(":hover")) {
          event.preventDefault();
          event.currentTarget.open = true;
        }
      }}
      onKeyDown={event => {
      if (event.key === "Escape" && event.currentTarget.open) {
        event.stopPropagation();
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }
    }}>
      <summary>{item.label}<span className="church-nav-chevron" aria-hidden="true" /></summary>
      <div className="church-submenu">
        {item.children.map(link => <a key={link.href} href={link.href}>{link.label}</a>)}
      </div>
    </details>);
}

export function ChurchNavigation({ headerDark = false }: { headerDark?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  return <>
    <div className="church-header-nav-slot">
      <nav className="church-desktop-nav" aria-label="Main navigation"><NavigationLinks hover /></nav>
    </div>
    <div className="church-header-end">
      <a href="/giving" className="church-button church-header-give">Giving</a>
      <button
        className="church-menu-toggle"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        data-testid="mobile-menu"
        data-header-tone={headerDark ? "dark" : "light"}
        onClick={() => {
          dialog.current?.showModal();
          setMenuOpen(true);
        }}
      >
        <span aria-hidden="true" /><span className="sr-only">Open menu</span>
      </button>
      <dialog className="church-mobile-menu" ref={dialog} aria-label="Church menu" onClick={event => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      onClose={() => setMenuOpen(false)}
      >
        <div className="church-menu-content">
          <button className="church-menu-close" type="button" onClick={() => dialog.current?.close()}>Close menu</button>
          <nav aria-label="Mobile navigation" className="church-mobile-nav">
            <NavigationLinks />
            <a href="/giving" className="church-button church-mobile-give">Giving</a>
          </nav>
        </div>
      </dialog>
    </div>
  </>;
}
