import type { Metadata } from "next";
import Link from "next/link";
import { PublicChrome } from "@/components/design-preview/PublicChrome";

export const metadata: Metadata = { title: "Shanah Worship preview" };

export default function MinistryPreviewPage() {
  return (
    <PublicChrome>
      <main>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/home/home-gallery-13.jpg" alt="Shanah City worship team on stage in matching green and orange garments" style={{ width: "100%", maxHeight: "78vh", objectFit: "cover", objectPosition: "center 20%" }} />
        <div className="dx27-page">
          <p className="dx27-kicker" style={{ color: "#10264a" }}>Worship and creative ministry</p>
          <h1>Shanah Worship</h1>
          <p className="dx27-lead">
            Worship, prayer, and creating space to encounter God’s presence. Men of Legacy, Women’s Ministry, Young Adults, Kids, and Prayer can each use this page shape with their own photograph and meeting time.
          </p>
          <div className="dx27-rows">
            <article>
              <h2>When they gather</h2>
              <p>Worship leads the Friday 7:00 PM and Sunday 10:00 AM services in Aurora. Rehearsal details stay with the existing worship workspace and are not restyled in this preview.</p>
            </article>
            <article>
              <h2>Ask about joining</h2>
              <p>Interest still goes through the current contact path. This page does not create a new form or a new permission.</p>
            </article>
          </div>
          <div className="dx27-actions">
            <Link className="dx27-btn" href="/contact">Contact the church</Link>
            <Link className="dx27-btn dx27-btn--line" href="/design-preview/2027#ministries">Back to ministries</Link>
          </div>
        </div>
      </main>
    </PublicChrome>
  );
}
