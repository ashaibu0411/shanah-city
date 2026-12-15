/**
 * Generates warm + studio static HTML preview variants.
 * Run: node _generate.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function shell({ variant, title, banner, active, body, desktop = false }) {
  const other = variant === "warm" ? "studio" : "warm";
  const otherLabel = variant === "warm" ? "Studio variant" : "Warm variant";
  const tabs = `
    <nav class="tabs-bottom" aria-label="Worship">
      <a class="${active === "home" ? "active" : ""}" href="01-dashboard.html"><span class="ico" aria-hidden="true">⌂</span>Home</a>
      <a class="${active === "music" ? "active" : ""}" href="music.html"><span class="ico" aria-hidden="true">♪</span>Music</a>
      <a class="${active === "schedule" ? "active" : ""}" href="06-schedule.html"><span class="ico" aria-hidden="true">▦</span>Schedule</a>
      <a class="${active === "connect" ? "active" : ""}" href="07-connect.html"><span class="ico" aria-hidden="true">◎</span>Connect</a>
      <a class="${active === "more" ? "active" : ""}" href="08-team.html"><span class="ico" aria-hidden="true">···</span>More</a>
    </nav>`;
  return `<!DOCTYPE html>
<html lang="en" data-variant="${variant}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${title}</title>
  <link rel="stylesheet" href="worship-preview.css" />
</head>
<body>
  <div class="preview-banner">${banner} · <a href="../${other}/index.html">${otherLabel}</a> · <a href="../index.html">Compare</a></div>
  <div class="shell${desktop ? " desktop" : ""}">
${body}
${desktop ? "" : tabs}
  </div>
  <script>
    function toggleTheme() {
      const root = document.documentElement;
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    }
  </script>
</body>
</html>
`;
}

function topbar({ title, search = true, back = "01-dashboard.html" }) {
  return `    <header class="topbar">
      <a class="icon-btn" href="${back}" aria-label="Back">‹</a>
      <h1>${title}</h1>
      ${search ? `<a class="icon-btn" href="02-search.html" aria-label="Search">⌕</a>` : ""}
      <button type="button" class="icon-btn" onclick="toggleTheme()" aria-label="Toggle theme">◐</button>
    </header>`;
}

const pages = {
  "index.html": (variant) => shell({
    variant,
    title: `Shanah Worship — ${variant === "warm" ? "Warm" : "Studio"}`,
    banner: `Preview · ${variant === "warm" ? "Warm proposed" : "Studio palette"} · not production`,
    active: "home",
    body: `
${topbar({ title: "Shanah Worship", back: "../index.html" })}
    <main class="page">
      <p class="eyebrow">${variant === "warm" ? "Warm proposal" : "Studio proposal"}</p>
      <h2 class="page-title">${variant === "warm" ? "Warm workspace" : "Studio workspace"}</h2>
      <p class="lede">Five destinations · Music hub · Search in every top bar · Assignment before Connect.</p>
      <div class="card">
        <div class="list-item"><div class="grow"><p class="t"><a href="01-dashboard.html">Dashboard</a></p><p class="meta">Next assignment first</p></div></div>
        <div class="list-item"><div class="grow"><p class="t"><a href="02-search.html">Search</a></p><p class="meta">Centralized</p></div></div>
        <div class="list-item"><div class="grow"><p class="t"><a href="music.html">Music</a></p><p class="meta">Setlists · Recordings · Rehearsal</p></div></div>
        <div class="list-item"><div class="grow"><p class="t"><a href="06-schedule.html">Schedule</a></p><p class="meta">Availability</p></div></div>
        <div class="list-item"><div class="grow"><p class="t"><a href="07-connect.html">Connect</a></p><p class="meta">Team conversation</p></div></div>
        <div class="list-item"><div class="grow"><p class="t"><a href="08-team.html">More / Team</a></p><p class="meta">Academy · Resources</p></div></div>
        <div class="list-item"><div class="grow"><p class="t"><a href="09-academy.html">Academy</a></p><p class="meta">Training</p></div></div>
        <div class="list-item"><div class="grow"><p class="t"><a href="10-desktop.html">Desktop</a></p><p class="meta">Unified shell + planner link</p></div></div>
      </div>
    </main>`,
  }),

  "01-dashboard.html": (variant) => shell({
    variant,
    title: "Worship Dashboard",
    banner: `Preview · Dashboard · ${variant}`,
    active: "home",
    body: `
${topbar({ title: "Shanah Worship", back: "index.html" })}
    <main class="page">
      <div class="hero-band"><span>Shanah Worship</span></div>
      <section class="card">
        <p class="eyebrow">Next assignment</p>
        <h2>Saturday Prayer &amp; Worship</h2>
        <p class="meta">Sat · Dec 19 · 7:00 PM · Sanctuary</p>
        <p class="meta" style="margin-top:0.25rem">Your part: Alto · 4 songs</p>
        <div class="btn-row">
          <a class="btn btn-primary" href="03-setlists.html">Open setlist</a>
          <a class="btn btn-ghost" href="music.html">Music</a>
        </div>
      </section>
      <section class="card">
        <h3>Preparation</h3>
        <div class="check"><input type="checkbox" disabled /><div><strong style="color:var(--ink)">Listen to assigned songs</strong></div></div>
        <div class="check"><input type="checkbox" disabled /><div><strong style="color:var(--ink)">Practice my vocal or instrumental part</strong></div></div>
        <div class="check"><input type="checkbox" disabled /><div><strong style="color:var(--ink)">Review service notes</strong></div></div>
        <div class="check"><input type="checkbox" disabled /><div><strong style="color:var(--ink)">Confirm my availability</strong><p class="meta"><a href="06-schedule.html">Confirm</a></p></div></div>
      </section>
      <section class="card">
        <p class="eyebrow">Upcoming rehearsal</p>
        <h3>Thursday rehearsal</h3>
        <p class="meta">Thu · Dec 18 · 6:30 PM · Choir room</p>
        <div class="btn-row"><a class="btn btn-ghost" href="06-schedule.html">View schedule</a></div>
      </section>
      <section class="card flat">
        <div class="row" style="justify-content:space-between;margin-bottom:0.45rem">
          <h3 style="margin:0">Music shortcuts</h3>
          <a href="music.html">All music</a>
        </div>
        <div class="grid-2">
          <a class="music-tile" href="03-setlists.html"><h3>Setlists</h3><p>This week’s songs</p></a>
          <a class="music-tile" href="04-recordings.html"><h3>Recordings</h3><p>Mixes &amp; stems</p></a>
        </div>
      </section>
      <section class="card">
        <div class="row" style="justify-content:space-between">
          <h3 style="margin:0">Team pulse</h3>
          <a href="07-connect.html">Open Connect</a>
        </div>
        <div class="pulse" style="margin-top:0.55rem">
          <div class="msg"><strong>Worship Lead</strong> · Arrive 15 min early Saturday.</div>
          <div class="msg"><strong>Jordan</strong> · Alto stem for “Way Maker” uploaded.</div>
        </div>
      </section>
      <section class="card">
        <h3>Announcements</h3>
        <p class="meta">No new ministry announcements.</p>
      </section>
    </main>`,
  }),

  "02-search.html": (variant) => shell({
    variant,
    title: "Worship Search",
    banner: `Preview · Search · ${variant}`,
    active: "home",
    body: `
    <header class="topbar">
      <a class="icon-btn" href="01-dashboard.html" aria-label="Back">‹</a>
      <a class="search-pill" href="02-search.html" role="search">⌕ &nbsp; way maker</a>
      <button type="button" class="icon-btn" onclick="toggleTheme()" aria-label="Toggle theme">◐</button>
    </header>
    <main class="page">
      <p class="eyebrow">Results</p>
      <h2 class="page-title" style="font-size:1.2rem">“way maker”</h2>
      <div class="card" style="padding-top:0.25rem;padding-bottom:0.25rem">
        <div class="result"><p class="type">Setlist song</p><p class="t" style="margin:0;color:var(--ink);font-weight:600">Way Maker</p><p class="meta">Saturday Prayer &amp; Worship · Key A</p></div>
        <div class="result"><p class="type">Recording</p><p class="t" style="margin:0;color:var(--ink);font-weight:600">Way Maker — Alto stem</p><p class="meta">Uploaded Dec 12</p></div>
        <div class="result"><p class="type">Song library</p><p class="t" style="margin:0;color:var(--ink);font-weight:600">Way Maker (Sinach)</p><p class="meta">Charts &amp; reference</p></div>
        <div class="result" style="border-bottom:0"><p class="type">Rehearsal</p><p class="t" style="margin:0;color:var(--ink);font-weight:600">Thursday — song block 2</p><p class="meta">Practice notes</p></div>
      </div>
    </main>`,
  }),

  "music.html": (variant) => shell({
    variant,
    title: "Music",
    banner: `Preview · Music hub · ${variant}`,
    active: "music",
    body: `
${topbar({ title: "Music" })}
    <main class="page">
      <p class="eyebrow">Practice &amp; repertoire</p>
      <h2 class="page-title">Music</h2>
      <p class="lede">Setlists, recordings, and rehearsal room in one place.</p>
      <div class="toolbar">
        <a class="seg on" href="music.html">Overview</a>
        <a class="seg" href="03-setlists.html">Setlists</a>
        <a class="seg" href="04-recordings.html">Recordings</a>
        <a class="seg" href="05-rehearsal.html">Rehearsal</a>
      </div>
      <a class="music-tile" href="03-setlists.html" style="margin-bottom:0.65rem"><h3>Setlists</h3><p>Current week · favorites · library</p></a>
      <a class="music-tile" href="04-recordings.html" style="margin-bottom:0.65rem"><h3>Recordings</h3><p>Full mixes and vocal / instrumental parts</p></a>
      <a class="music-tile" href="05-rehearsal.html"><h3>Rehearsal Room</h3><p>Part practice, segments, and takes</p></a>
    </main>`,
  }),

  "03-setlists.html": (variant) => shell({
    variant,
    title: "Setlists",
    banner: `Preview · Setlists · ${variant}`,
    active: "music",
    body: `
${topbar({ title: "Setlists", back: "music.html" })}
    <main class="page">
      <div class="toolbar">
        <a class="seg" href="music.html">Overview</a>
        <a class="seg on" href="03-setlists.html">Setlists</a>
        <a class="seg" href="04-recordings.html">Recordings</a>
        <a class="seg" href="05-rehearsal.html">Rehearsal</a>
      </div>
      <div class="card">
        <p class="eyebrow">This week</p>
        <h2>Saturday Prayer &amp; Worship</h2>
        <p class="meta">4 songs · published</p>
        <div class="list-item"><div class="thumb">1</div><div class="grow"><p class="t">Open the Eyes of My Heart</p><p class="meta">Key E</p></div></div>
        <div class="list-item"><div class="thumb">2</div><div class="grow"><p class="t">Way Maker</p><p class="meta">Key A · Alto stem ready</p></div></div>
        <div class="list-item"><div class="thumb">3</div><div class="grow"><p class="t">Goodness of God</p><p class="meta">Key Bb</p></div></div>
        <div class="list-item"><div class="thumb">4</div><div class="grow"><p class="t">Great Are You Lord</p><p class="meta">Key A</p></div></div>
        <div class="btn-row">
          <a class="btn btn-primary" href="05-rehearsal.html">Practice this set</a>
          <a class="btn btn-ghost" href="04-recordings.html">Recordings</a>
        </div>
      </div>
    </main>`,
  }),

  "04-recordings.html": (variant) => shell({
    variant,
    title: "Recordings",
    banner: `Preview · Recordings · ${variant}`,
    active: "music",
    body: `
${topbar({ title: "Recordings", back: "music.html" })}
    <main class="page">
      <div class="toolbar">
        <a class="seg" href="music.html">Overview</a>
        <a class="seg" href="03-setlists.html">Setlists</a>
        <a class="seg on" href="04-recordings.html">Recordings</a>
        <a class="seg" href="05-rehearsal.html">Rehearsal</a>
      </div>
      <div class="card">
        <div class="list-item"><div class="thumb">▶</div><div class="grow"><p class="t">Way Maker — Full mix</p><p class="meta">3:42 · Dec 12</p></div><span class="chip">New</span></div>
        <div class="list-item"><div class="thumb">▶</div><div class="grow"><p class="t">Way Maker — Alto</p><p class="meta">3:40 · Dec 12</p></div></div>
        <div class="list-item"><div class="thumb">▶</div><div class="grow"><p class="t">Goodness of God — Full mix</p><p class="meta">4:05 · Dec 11</p></div></div>
        <div class="list-item"><div class="thumb">▶</div><div class="grow"><p class="t">Thursday rehearsal capture</p><p class="meta">18:20 · Dec 11</p></div></div>
      </div>
    </main>`,
  }),

  "05-rehearsal.html": (variant) => shell({
    variant,
    title: "Rehearsal Room",
    banner: `Preview · Rehearsal · ${variant}`,
    active: "music",
    body: `
${topbar({ title: "Rehearsal Room", back: "music.html" })}
    <main class="page">
      <div class="toolbar">
        <a class="seg" href="music.html">Overview</a>
        <a class="seg" href="03-setlists.html">Setlists</a>
        <a class="seg" href="04-recordings.html">Recordings</a>
        <a class="seg on" href="05-rehearsal.html">Rehearsal</a>
      </div>
      <div class="card">
        <p class="eyebrow">Your part</p>
        <h2>Alto · Way Maker</h2>
        <p class="meta">Loop practice · tempo 72</p>
        <div class="btn-row">
          <button type="button" class="btn btn-primary">Play alto stem</button>
          <button type="button" class="btn btn-ghost">Record take</button>
        </div>
      </div>
      <div class="card">
        <h3>Song segments</h3>
        <div class="list-item"><div class="grow"><p class="t">Verse 1</p><p class="meta">0:00 – 0:42</p></div></div>
        <div class="list-item"><div class="grow"><p class="t">Chorus</p><p class="meta">0:42 – 1:18</p></div></div>
        <div class="list-item"><div class="grow"><p class="t">Bridge</p><p class="meta">1:18 – 2:05</p></div></div>
      </div>
    </main>`,
  }),

  "06-schedule.html": (variant) => shell({
    variant,
    title: "Schedule",
    banner: `Preview · Schedule · ${variant}`,
    active: "schedule",
    body: `
${topbar({ title: "Schedule" })}
    <main class="page">
      <div class="toolbar">
        <button type="button" class="seg on">Mine</button>
        <button type="button" class="seg">Calendar</button>
        <button type="button" class="seg">Availability</button>
      </div>
      <div class="card">
        <p class="eyebrow">Needs response</p>
        <h3>Saturday Prayer &amp; Worship</h3>
        <p class="meta">Sat · Dec 19 · 7:00 PM</p>
        <div class="btn-row">
          <button type="button" class="btn btn-primary">Available</button>
          <button type="button" class="btn btn-ghost">Unavailable</button>
        </div>
      </div>
      <div class="card">
        <h3>Upcoming</h3>
        <div class="list-item"><div class="grow"><p class="t">Thursday rehearsal</p><p class="meta">Dec 18 · 6:30 PM</p></div><span class="chip accent">Confirmed</span></div>
        <div class="list-item"><div class="grow"><p class="t">Saturday Prayer &amp; Worship</p><p class="meta">Dec 19 · 7:00 PM · Alto</p></div><span class="chip">Pending</span></div>
        <div class="list-item"><div class="grow"><p class="t">Sunday Morning Worship</p><p class="meta">Dec 21 · 10:00 AM</p></div></div>
      </div>
    </main>`,
  }),

  "07-connect.html": (variant) => shell({
    variant,
    title: "Team Connect",
    banner: `Preview · Connect · ${variant}`,
    active: "connect",
    body: `
${topbar({ title: "Team Connect" })}
    <main class="page">
      <div class="msg"><strong>Worship Lead</strong><br />Reminder: arrive 15 min early Saturday.</div>
      <div class="msg"><strong>Jordan</strong><br />Alto stem for “Way Maker” is uploaded.</div>
      <div class="setlist-card">
        <p class="eyebrow" style="margin:0">Shared setlist</p>
        <p class="t" style="margin:0.2rem 0;color:var(--ink);font-weight:700">Saturday Prayer &amp; Worship</p>
        <ol>
          <li>Open the Eyes of My Heart — E</li>
          <li>Way Maker — A</li>
          <li>Goodness of God — Bb</li>
          <li>Great Are You Lord — A</li>
        </ol>
        <div class="btn-row"><a class="btn btn-ghost" href="03-setlists.html">Open setlist</a></div>
      </div>
      <div class="msg"><strong>Alex</strong><br />Can someone confirm keys for song 3?</div>
      <div class="composer">
        <input type="text" placeholder="Message the worship team…" aria-label="Message" />
        <button type="button" class="btn btn-primary">Send</button>
      </div>
    </main>`,
  }),

  "08-team.html": (variant) => shell({
    variant,
    title: "More",
    banner: `Preview · More · ${variant}`,
    active: "more",
    body: `
${topbar({ title: "More" })}
    <main class="page">
      <p class="eyebrow">Workspace</p>
      <h2 class="page-title">More</h2>
      <div class="card">
        <h3>Worship team</h3>
        <div class="list-item"><div class="thumb">WL</div><div class="grow"><p class="t">Worship Lead</p><p class="meta">Leader</p></div></div>
        <div class="list-item"><div class="thumb">A</div><div class="grow"><p class="t">You</p><p class="meta">Alto</p></div></div>
      </div>
      <div class="card">
        <h3>Also here</h3>
        <div class="list-item"><div class="grow"><p class="t"><a href="09-academy.html">Worship Academy</a></p><p class="meta">Training paths</p></div></div>
        <div class="list-item"><div class="grow"><p class="t">Resources</p><p class="meta">Charts &amp; guides</p></div></div>
        <div class="list-item"><div class="grow"><p class="t">Song suggestions</p><p class="meta">Submit ideas</p></div></div>
        <div class="list-item"><div class="grow"><p class="t">Worship planner</p><p class="meta">Same visual shell · separate routes &amp; permissions</p></div></div>
      </div>
    </main>`,
  }),

  "09-academy.html": (variant) => shell({
    variant,
    title: "Academy",
    banner: `Preview · Academy · ${variant}`,
    active: "more",
    body: `
${topbar({ title: "Academy", back: "08-team.html" })}
    <main class="page">
      <p class="eyebrow">Training</p>
      <h2 class="page-title">Worship Academy</h2>
      <div class="card">
        <span class="chip accent">In progress</span>
        <h3 style="margin-top:0.45rem">Vocal foundations</h3>
        <p class="meta">3 of 8 lessons</p>
        <div class="btn-row"><button type="button" class="btn btn-primary">Continue</button></div>
      </div>
      <div class="card">
        <h3>Paths</h3>
        <div class="list-item"><div class="grow"><p class="t">New team orientation</p><p class="meta">Required · 4 lessons</p></div></div>
        <div class="list-item"><div class="grow"><p class="t">Harmony &amp; blend</p><p class="meta">Intermediate</p></div></div>
      </div>
    </main>`,
  }),

  "10-desktop.html": (variant) => shell({
    variant,
    title: "Desktop Workspace",
    banner: `Preview · Desktop · ${variant}`,
    active: "home",
    desktop: true,
    body: `
    <aside class="side-nav">
      <div class="brand">Shanah Worship</div>
      <a class="active" href="10-desktop.html">Home</a>
      <a href="02-search.html">Search</a>
      <a href="music.html">Music</a>
      <a href="03-setlists.html">— Setlists</a>
      <a href="04-recordings.html">— Recordings</a>
      <a href="05-rehearsal.html">— Rehearsal</a>
      <a href="06-schedule.html">Schedule</a>
      <a href="07-connect.html">Connect</a>
      <a href="08-team.html">More</a>
      <a href="09-academy.html">Academy</a>
      <p class="meta" style="margin:1rem 0.65rem 0.35rem">Planner (leaders)</p>
      <a href="#">Worship planner</a>
      <button type="button" class="btn btn-ghost" style="width:100%;margin-top:1rem" onclick="toggleTheme()">Toggle theme</button>
    </aside>
    <main class="desktop-main">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap;margin-bottom:0.85rem">
        <div>
          <p class="eyebrow">Dashboard</p>
          <h2 class="page-title" style="margin-bottom:0.2rem">This week</h2>
          <p class="meta">Unified shell with choir + planner entry · separate auth</p>
        </div>
        <a class="search-pill" href="02-search.html" style="max-width:280px;flex:1">⌕ &nbsp; Search worship…</a>
      </div>
      <div style="display:grid;grid-template-columns:1.35fr 1fr;gap:0.85rem">
        <div>
          <section class="card">
            <p class="eyebrow">Next assignment</p>
            <h2>Saturday Prayer &amp; Worship</h2>
            <p class="meta">Sat · Dec 19 · 7:00 PM · Alto</p>
            <div class="btn-row">
              <a class="btn btn-primary" href="03-setlists.html">Open setlist</a>
              <a class="btn btn-ghost" href="music.html">Music</a>
            </div>
          </section>
          <section class="card">
            <h3>Preparation</h3>
            <div class="check"><input type="checkbox" disabled /><div><strong style="color:var(--ink)">Listen to assigned songs</strong></div></div>
            <div class="check"><input type="checkbox" disabled /><div><strong style="color:var(--ink)">Practice my vocal or instrumental part</strong></div></div>
            <div class="check"><input type="checkbox" disabled /><div><strong style="color:var(--ink)">Review service notes</strong></div></div>
            <div class="check"><input type="checkbox" disabled /><div><strong style="color:var(--ink)">Confirm my availability</strong></div></div>
          </section>
        </div>
        <div>
          <section class="card">
            <h3>Thursday rehearsal</h3>
            <p class="meta">Dec 18 · 6:30 PM · Choir room</p>
          </section>
          <section class="card">
            <div class="row" style="justify-content:space-between"><h3 style="margin:0">Team pulse</h3><a href="07-connect.html">Open</a></div>
            <div class="pulse" style="margin-top:0.55rem">
              <div class="msg"><strong>Worship Lead</strong> · Arrive 15 min early.</div>
              <div class="msg"><strong>Jordan</strong> · Alto stem uploaded.</div>
            </div>
          </section>
        </div>
      </div>
    </main>`,
  }),
};

for (const variant of ["warm", "studio"]) {
  const dir = path.join(__dirname, variant);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(__dirname, "worship-preview.css"), path.join(dir, "worship-preview.css"));
  for (const [name, fn] of Object.entries(pages)) {
    fs.writeFileSync(path.join(dir, name), fn(variant), "utf8");
  }
}

const compare = `<!DOCTYPE html>
<html lang="en" data-variant="studio">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>Shanah Worship — Design Comparison</title>
  <link rel="stylesheet" href="worship-preview.css" />
</head>
<body style="padding-bottom:1rem">
  <div class="preview-banner">Phase Zero refinement · two variants · not production</div>
  <div class="shell" style="max-width:560px">
    <header class="topbar">
      <h1>Design comparison</h1>
      <button type="button" class="icon-btn" onclick="document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark'" aria-label="Theme">◐</button>
    </header>
    <main class="page">
      <p class="lede">Choose a visual direction. Both propose the same IA over <strong>existing</strong> features: Home · Music (Setlists / Recordings / Rehearsal) · Schedule · Connect · More. Top-bar worship search is proposed (not shipped). No new ministry products.</p>
      <div class="compare-grid">
        <div class="compare-card">
          <h2>A · Warm proposed</h2>
          <p class="meta">Porcelain page, forest-green primary actions, restrained brass. Original Phase Zero direction, refined.</p>
          <div class="swatches" aria-hidden="true">
            <span class="swatch" style="background:#FAF9F7"></span>
            <span class="swatch" style="background:#FFFFFF"></span>
            <span class="swatch" style="background:#32634F"></span>
            <span class="swatch" style="background:#6B5A2E"></span>
            <span class="swatch" style="background:#142238"></span>
          </div>
          <div class="btn-row">
            <a class="btn btn-primary" href="warm/01-dashboard.html">Open warm dashboard</a>
            <a class="btn btn-ghost" href="warm/index.html">Warm index</a>
          </div>
        </div>
        <div class="compare-card">
          <h2>B · Studio palette</h2>
          <p class="meta">Midnight navy, studio charcoal, warm white, muted brass, slate, forest green — professional music-studio direction.</p>
          <div class="swatches" aria-hidden="true">
            <span class="swatch" style="background:#142238"></span>
            <span class="swatch" style="background:#20252C"></span>
            <span class="swatch" style="background:#FAF9F6"></span>
            <span class="swatch" style="background:#B49A68"></span>
            <span class="swatch" style="background:#667085"></span>
            <span class="swatch" style="background:#32634F"></span>
          </div>
          <div class="btn-row">
            <a class="btn btn-primary" href="studio/01-dashboard.html">Open studio dashboard</a>
            <a class="btn btn-ghost" href="studio/index.html">Studio index</a>
          </div>
        </div>
      </div>
      <div class="card" style="margin-top:0.85rem">
        <h3>Side-by-side links</h3>
        <div class="list-item"><div class="grow"><p class="t">Dashboard</p><p class="meta"><a href="warm/01-dashboard.html">Warm</a> · <a href="studio/01-dashboard.html">Studio</a></p></div></div>
        <div class="list-item"><div class="grow"><p class="t">Music hub</p><p class="meta"><a href="warm/music.html">Warm</a> · <a href="studio/music.html">Studio</a></p></div></div>
        <div class="list-item"><div class="grow"><p class="t">Search</p><p class="meta"><a href="warm/02-search.html">Warm</a> · <a href="studio/02-search.html">Studio</a></p></div></div>
        <div class="list-item"><div class="grow"><p class="t">Schedule</p><p class="meta"><a href="warm/06-schedule.html">Warm</a> · <a href="studio/06-schedule.html">Studio</a></p></div></div>
        <div class="list-item"><div class="grow"><p class="t">Connect</p><p class="meta"><a href="warm/07-connect.html">Warm</a> · <a href="studio/07-connect.html">Studio</a></p></div></div>
        <div class="list-item"><div class="grow"><p class="t">Desktop</p><p class="meta"><a href="warm/10-desktop.html">Warm</a> · <a href="studio/10-desktop.html">Studio</a></p></div></div>
      </div>
    </main>
  </div>
</body>
</html>
`;

fs.writeFileSync(path.join(__dirname, "index.html"), compare, "utf8");

// Remove obsolete root-level page copies if present (kept index + css + generator)
for (const obsolete of [
  "01-dashboard.html", "02-search.html", "03-setlists.html", "04-recordings.html",
  "05-rehearsal.html", "06-schedule.html", "07-connect.html", "08-team.html",
  "09-academy.html", "10-desktop.html",
]) {
  const p = path.join(__dirname, obsolete);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

console.log("Generated warm + studio variants and comparison index.");
