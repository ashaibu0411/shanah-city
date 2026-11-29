"use client";

import { useRef } from "react";

const links = [
  { label: "About", href: "/about" },
  { label: "Plan a Visit", href: "/visit" },
  { label: "Events", href: "/events" },
  { label: "Connect", children: [
    { label: "Ministries", href: "/ministries" },
    { label: "Contact", href: "/contact" },
    { label: "Download the App", href: "/app" },
  ] },
  { label: "Watch", children: [
    { label: "Watch Live", href: "/watch" },
    { label: "Sermons", href: "/messages" },
  ] },
] as const;

function NavigationLinks() {
  return links.map(item => "href" in item
    ? <a key={item.label} href={item.href}>{item.label}</a>
    : <details key={item.label} name="church-navigation" onKeyDown={event => {
      if (event.key === "Escape" && event.currentTarget.open) {
        event.stopPropagation();
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }
    }}>
      <summary>{item.label}<span aria-hidden="true" /></summary>
      <div className="church-submenu">
        {item.children.map(link => <a key={link.href} href={link.href}>{link.label}</a>)}
      </div>
    </details>);
}

export function ChurchNavigation() {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <nav className="church-desktop-nav" aria-label="Main navigation"><NavigationLinks /></nav>
    <a href="/give" className="church-button church-header-give">Give</a>
    <button className="church-menu-toggle" type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <span aria-hidden="true" /><span className="sr-only">Open menu</span>
    </button>
    <dialog className="church-mobile-menu" ref={dialog} aria-label="Church menu" onClick={event => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    }}>
      <div className="church-menu-content">
        <button type="button" onClick={() => dialog.current?.close()}>Close menu</button>
        <nav aria-label="Mobile navigation"><NavigationLinks /><a href="/give">Give</a></nav>
      </div>
    </dialog>
  </>;
}
