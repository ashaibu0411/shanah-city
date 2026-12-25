import type { Metadata } from "next";
import Link from "next/link";
import { PublicChrome } from "@/components/design-preview/PublicChrome";

export const metadata: Metadata = { title: "We Are Going Home preview" };

const slots = [
  {
    title: "Property photography",
    body: "No property photograph is in the public asset library. The gathering photograph on this page is the church as it is today, not a building site.",
  },
  {
    title: "Campaign film",
    body: "The public folder has no campaign video. A synthetic test clip is not used. When the existing film is provided, it will play muted, with the still photograph as the phone fallback.",
  },
  {
    title: "Architectural renderings",
    body: "No rendering file is on record. This block stays empty until an approved drawing is added.",
  },
  {
    title: "Walkthrough",
    body: "Interactive 3D exploration is planned and not built. Nothing here pretends to be a model.",
  },
  {
    title: "Fundraising progress",
    body: "Building Fund is an existing restricted fund. Gifts already post through the current giving page. This preview shows no dollar amount, no goal, and no percent, because those figures have not been cleared for publication.",
  },
];

export default function GoingHomePreviewPage() {
  return (
    <PublicChrome>
      <main>
        <section className="dx27-split">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/home/home-gallery-20.jpg" alt="The congregation standing in worship at Shanah City" />
          <div className="dx27-split__copy">
            <p className="dx27-kicker">Aurora</p>
            <h2>We are going home.</h2>
            <p className="dx27-scripture">Come taste and see that the Lord is good.</p>
            <p>A home for Shanah City. Acquisition status, size, and cost are not stated here because they are not published in the church record this preview is allowed to use.</p>
          </div>
        </section>
        <section className="dx27-band" style={{ background: "#111", color: "#fff" }}>
          <div className="dx27-slots">
            {slots.map((slot) => (
              <article key={slot.title} className="dx27-slot">
                <strong>{slot.title}</strong>
                <p>{slot.body}</p>
              </article>
            ))}
          </div>
          <div className="dx27-actions">
            <Link className="dx27-btn" href="/give" style={{ background: "#c9a66b", color: "#10264a" }}>Open current giving</Link>
          </div>
          <p style={{ maxWidth: "40rem", color: "rgba(255,255,255,0.78)" }}>
            Building Fund gifts stay on the existing Building Fund page. They are not mixed into tithes or offerings. This link leaves the preview and opens the current secure giving flow.
          </p>
        </section>
      </main>
    </PublicChrome>
  );
}
