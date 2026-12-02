"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { MiracleWallSubmitForm } from "@/components/miracle-wall/MiracleWallSubmitForm";
import type { MiracleWallPublicRecord } from "@/lib/miracle-wall-types";

const PAGE_SIZE = 9;
const CLAMP_AT = 320;

function prayerText(item: MiracleWallPublicRecord) {
  return item.testimony?.trim() || item.body;
}

function MiracleCard({
  item,
  action,
  onReact,
}: {
  item: MiracleWallPublicRecord;
  action: "pray" | "praise";
  onReact: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const text = prayerText(item);
  const long = text.length > CLAMP_AT;
  const showName = item.visibility === "public" && item.displayName && item.displayName !== "Anonymous";

  return (
    <article className="miracle-card">
      <p className={long && !expanded ? "miracle-clamp" : undefined}>{text}</p>
      {long ? (
        <button type="button" className="miracle-more" onClick={() => setExpanded((open) => !open)}>
          {expanded ? "Show less" : "Read more"}
        </button>
      ) : null}
      <div className="miracle-card-foot">
        {showName ? <p className="miracle-card-name">{item.displayName}</p> : null}
        <button
          type="button"
          className={item.viewerIsPraying ? "miracle-react is-on" : "miracle-react"}
          aria-pressed={item.viewerIsPraying}
          onClick={() => onReact(item.id)}
        >
          {action === "praise"
            ? item.viewerIsPraying
              ? "Praising God"
              : "Praise God"
            : item.viewerIsPraying
              ? "Praying"
              : "I'm praying"}
          {item.prayingCount > 0 ? <span> {item.prayingCount}</span> : null}
        </button>
      </div>
    </article>
  );
}

function CardGrid({
  items,
  action,
  onReact,
  empty,
}: {
  items: MiracleWallPublicRecord[];
  action: "pray" | "praise";
  onReact: (id: string) => void;
  empty: ReactNode;
}) {
  const [visible, setVisible] = useState(PAGE_SIZE);
  if (items.length === 0) return <>{empty}</>;
  const shown = items.slice(0, visible);
  return (
    <>
      <div className="miracle-grid">
        {shown.map((item) => (
          <MiracleCard key={item.id} item={item} action={action} onReact={onReact} />
        ))}
      </div>
      {visible < items.length ? (
        <button type="button" className="miracle-load" onClick={() => setVisible((count) => count + PAGE_SIZE)}>
          Load more
        </button>
      ) : null}
    </>
  );
}

export function MiracleWallPage({
  signedIn,
  canModerate,
  scriptClass,
  editorialClass,
  defaultName,
  defaultEmail,
}: {
  signedIn: boolean;
  canModerate: boolean;
  scriptClass: string;
  editorialClass: string;
  defaultName?: string;
  defaultEmail?: string;
}) {
  const [requests, setRequests] = useState<MiracleWallPublicRecord[]>([]);
  const [stories, setStories] = useState<MiracleWallPublicRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [testimonyOpen, setTestimonyOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [wallRes, testimonyRes] = await Promise.all([
        fetch("/api/miracle-wall"),
        fetch("/api/miracle-wall?view=testimonies"),
      ]);
      const wallData = await wallRes.json();
      const testimonyData = await testimonyRes.json();
      if (!wallRes.ok) throw new Error(wallData.error || "Could not load the wall.");
      const wall = (wallData.requests ?? []) as MiracleWallPublicRecord[];
      const published = (testimonyData.testimonies ?? []) as MiracleWallPublicRecord[];
      const seen = new Set<string>();
      const combined = [...wall.filter((item) => item.isAnswered), ...published].filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
      setRequests(wall.filter((item) => !item.isAnswered));
      setStories(combined);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load the wall.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function react(id: string, hash: string) {
    if (!signedIn) {
      window.location.href = `/sign-in?next=${encodeURIComponent(`/miracle-wall${hash}`)}`;
      return;
    }
    const response = await fetch(`/api/miracle-wall/${encodeURIComponent(id)}/pray`, { method: "POST" });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.error || "Could not update.");
      return;
    }
    const apply = (item: MiracleWallPublicRecord) =>
      item.id === id ? { ...item, viewerIsPraying: data.praying, prayingCount: data.prayingCount } : item;
    setRequests((items) => items.map(apply));
    setStories((items) => items.map(apply));
  }

  return (
    <>
      <section id="share-request" className="miracle-band miracle-share">
        <div className="miracle-share-inner">
          <div className="miracle-rule-heading">
            <span className="miracle-rule" aria-hidden="true" />
            <h2 className={editorialClass}>What are you believing God for?</h2>
            <span className="miracle-rule" aria-hidden="true" />
          </div>
          <p className="miracle-share-lede">
            A church account is not required. Confidential requests stay with the prayer team. Anything
            shared on the wall is anonymous and reviewed before it appears.
          </p>
          <MiracleWallSubmitForm
            signedIn={signedIn}
            defaultName={defaultName}
            defaultEmail={defaultEmail}
            variant="embedded"
          />
          {signedIn ? (
            <a className="miracle-quiet-link" href="/miracle-wall/my">
              My prayers
            </a>
          ) : null}
        </div>
      </section>

      <section id="prayer-wall" className="miracle-band miracle-board-band">
        <div className="miracle-board-inner">
          <h2 className="miracle-board-title">
            <span className={scriptClass}>Miracle</span>
            <span className={editorialClass}>Prayer Wall</span>
          </h2>
          <p className="miracle-board-lede">Pray together. Believe together.</p>
          <p className="miracle-board-note">Approved requests appear here after Prayer Warrior review.</p>
          {canModerate ? (
            <a className="miracle-quiet-link miracle-quiet-link-light" href="/admin/miracle-wall">
              Review submissions
            </a>
          ) : null}
          {message ? <p className="miracle-board-note">{message}</p> : null}
          {loading ? <p className="miracle-board-note">Gathering prayers…</p> : null}
          {!loading ? (
            <CardGrid
              items={requests}
              action="pray"
              onReact={(id) => void react(id, "#prayer-wall")}
              empty={
                <div className="miracle-empty">
                  <p className={editorialClass}>Be the first to believe out loud.</p>
                  <p>When a request is approved, it will be prayed over here.</p>
                  <a href="#share-request">Share a prayer request</a>
                </div>
              }
            />
          ) : null}
        </div>
      </section>

      <section id="god-did-it" className="miracle-band miracle-praise">
        <div className="miracle-share-inner">
          <h2 className={`${editorialClass} miracle-god-title`}>GOD DID IT!</h2>
          <p className={`${scriptClass} miracle-god-script`}>Evidence of His Faithfulness</p>
          <p className="miracle-share-lede">Every testimony is evidence of His faithfulness.</p>
          <button
            type="button"
            className="miracle-send"
            onClick={() => setTestimonyOpen(true)}
            aria-expanded={testimonyOpen}
          >
            Share Your Testimony
          </button>
          {testimonyOpen ? (
            <div id="share-testimony" className="miracle-testimony-form">
              <MiracleWallSubmitForm
                signedIn={signedIn}
                defaultName={defaultName}
                defaultEmail={defaultEmail}
                mode="testimony"
                variant="embedded"
              />
            </div>
          ) : null}
          {loading ? <p className="miracle-share-lede">Gathering testimonies…</p> : null}
          {!loading ? (
            <CardGrid
              items={stories}
              action="praise"
              onReact={(id) => void react(id, "#god-did-it")}
              empty={
                <div className="miracle-empty miracle-empty-cream">
                  <p className={editorialClass}>Testimonies will gather here.</p>
                  <p>An answered prayer appears after it is reviewed and approved.</p>
                </div>
              }
            />
          ) : null}
        </div>
      </section>
    </>
  );
}
