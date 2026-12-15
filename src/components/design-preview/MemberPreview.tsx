"use client";

import Link from "next/link";
import { useState } from "react";

const home = "/design-preview/2027";

const side = [
  { href: `${home}/member`, label: "Home" },
  { href: "/devotions", label: "Devotions" },
  { href: "/meetings", label: "Meetings" },
  { href: "/groups", label: "Groups" },
  { href: "/community", label: "Community" },
  { href: "/messages", label: "Notifications" },
  { href: "/profile/giving", label: "My Giving" },
  { href: "/profile", label: "My Family" },
  { href: "/check-in", label: "My Serving" },
  { href: "/miracle-wall", label: "Prayer" },
  { href: "/profile", label: "Profile" },
];

export function MemberPreview() {
  const [more, setMore] = useState(false);

  return (
    <div className="dx27-member">
      <div className="dx27-review">
        <span>Member preview. You are not signed in. Admin workspaces stay on their current design.</span>
        <nav aria-label="Preview pages">
          <Link href={home}>Public home</Link>
          <Link href={`${home}/sign-in`}>Sign in</Link>
        </nav>
      </div>
      <header className="dx27-member__top">
        <Link href={home} className="dx27-logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/shanah-city-logo.png" alt="" width={40} height={40} />
          <span>Member home</span>
        </Link>
        <Link href={`${home}/sign-in`}>Sign in</Link>
      </header>
      <div className="dx27-member__layout">
        <nav className="dx27-member__side" aria-label="Member">
          <p className="dx27-kicker">Your church</p>
          {side.map((item) => (
            <Link key={item.label} href={item.href} aria-current={item.label === "Home" ? "page" : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>
        <main className="dx27-member__main">
          <p className="dx27-kicker" style={{ color: "#10264a" }}>Desktop and phone</p>
          <h1>Welcome back.</h1>
          <p className="dx27-lead">
            This is the proposed member home. On a wide screen the navy list stays at the left. On a phone it becomes Home, Devotions, Giving, and More. No gift total is shown.
          </p>
          <div className="dx27-rows">
            <article>
              <h2>Spiritual development</h2>
              <p>Daily devotions already live at Devotions. This home leads with the reading instead of a row of statistics.</p>
            </article>
            <article>
              <h2>This week</h2>
              <p>Friday 7:00 PM and Sunday 10:00 AM in Aurora. Meetings, groups, and the calendar remain the current tools.</p>
            </article>
            <article>
              <h2>My Giving</h2>
              <p>History stays on the existing giving record. This preview does not display an amount.</p>
            </article>
            <article>
              <h2>My Family</h2>
              <p>Family members are edited on the profile. There is no separate family page yet.</p>
            </article>
            <article>
              <h2>My Serving</h2>
              <p>Serving is check-in, groups, and Kids Ministry where the account has access. There is no single serving page yet.</p>
            </article>
            <article>
              <h2>Prayer and care</h2>
              <p>Prayer requests use Miracle Wall. Pastoral conversation stays with the current contact and care tools. Ask Shepherd remains a leadership tool, not a public member tile.</p>
            </article>
          </div>
        </main>
      </div>
      <nav className="dx27-dock" aria-label="Member phone">
        <Link href={`${home}/member`}>Home</Link>
        <Link href="/devotions">Devotions</Link>
        <Link href="/profile/giving">Giving</Link>
        <button type="button" aria-expanded={more} onClick={() => setMore(true)}>More</button>
      </nav>
      {more ? (
        <div className="dx27-sheet" role="dialog" aria-label="More">
          <header>
            <strong>More</strong>
            <button type="button" onClick={() => setMore(false)}>Close</button>
          </header>
          {side.filter((item) => !["Home", "Devotions", "My Giving"].includes(item.label)).map((item) => (
            <Link key={item.label} href={item.href} onClick={() => setMore(false)}>{item.label}</Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
