import type { Metadata } from "next";
import Link from "next/link";
import { PublicChrome } from "@/components/design-preview/PublicChrome";

export const metadata: Metadata = { title: "Plan your visit preview" };

export default function VisitPreviewPage() {
  return (
    <PublicChrome>
      <main className="dx27-page">
        <p className="dx27-kicker" style={{ color: "#10264a" }}>Plan your visit</p>
        <h1>Come as you are.</h1>
        <p className="dx27-lead">
          A typical service lasts about two and a half hours. Worship is led by Shanah City Worship. Children are welcome, and there is time to meet people afterward.
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="dx27-wide" src="/home/home-gallery-20.jpg" alt="The congregation standing in worship at Shanah City" />
        <div className="dx27-rows">
          <article>
            <h2>Aurora</h2>
            <p>Physical congregation. 380 S Potomac Street, Unit 120, Aurora, CO 80012. Friday 7:00 PM and Sunday 10:00 AM, America/Denver. Pastor: Aps. Zaq Nombre.</p>
            <p><a href="https://www.google.com/maps/search/?api=1&query=380+S+Potomac+Street+Aurora+CO+80012">Open the map</a></p>
          </article>
          <article>
            <h2>Accra</h2>
            <p>Recorded campus in Accra, Ghana, with Friday 7:00 PM and Sunday 10:00 AM GMT on file, and Jozzy Owusu listed as pastor. The record has no street address. Directions are by email to admin@shanahcity.org. This preview does not invent an address or call it a future site.</p>
          </article>
          <article>
            <h2>Online</h2>
            <p>Shanah City Online is the worldwide stream, Friday and Sunday on Mountain Time. It is not a physical campus. No other campus is recorded.</p>
          </article>
          <article>
            <h2>What to expect</h2>
            <p>Engaging worship and a prophetic atmosphere. A diverse church family. Children’s ministry and childcare. Fellowship, coffee, and donuts.</p>
          </article>
        </div>
        <div className="dx27-actions">
          <Link className="dx27-btn" href="/connect">Open the current visit page</Link>
        </div>
      </main>
    </PublicChrome>
  );
}
