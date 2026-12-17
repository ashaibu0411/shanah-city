import Image from "next/image";
import type { Metadata } from "next";
import { buildingCampaign, buildingGiftUrl, buildingShareUrl } from "@/lib/building-campaign";
import { churchPhotos } from "@/lib/church-section-artwork";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(site.website),
  title: "Building for Generations | Shanah City Building Fund",
  description: "Join Shanah City Church in our $1,000,000 campaign to pursue a permanent church home on East Alameda Parkway in Aurora, Colorado.",
  alternates: { canonical: buildingCampaign.canonical },
  openGraph: {
    title: "Building for Generations — Shanah City",
    description: "Partner with the $1,000,000 Alameda building campaign.",
    url: buildingCampaign.canonical,
    images: [{ url: churchPhotos.congregation.src }],
  },
};

const impact = [
  { title: "Worship and revival", text: "A permanent place to gather for prayer, worship and the preaching of God's Word." },
  { title: "Children and young people", text: "Room for age-appropriate discipleship, caring classrooms and the next generation to grow in faith." },
  { title: "Families and community", text: "Space to strengthen families, welcome our neighbors and serve Aurora through ministry and outreach." },
];

export default function BuildingFundPage() {
  return (
    <main className="church-building-campaign">
      <section className="church-section church-building-hero">
        <div className="church-width church-split">
          <div>
            <p className="church-building-kicker">{buildingCampaign.theme}</p>
            <h1>{buildingCampaign.title}.</h1>
            <p className="church-building-lead">Help us pursue a permanent home for Shanah City Church and make room for generations to encounter God.</p>
            <p className="church-building-property">Proposed location: <strong>{buildingCampaign.property}</strong></p>
            <div className="church-building-target">
              <span className="church-building-goal">{buildingCampaign.goalLabel}</span>
              <p>Building Fund fundraising goal</p>
              <small>Verified fundraising updates will be shared as they become available.</small>
            </div>
            <div className="church-actions">
              <a className="church-button" href={buildingGiftUrl()}>Give to the Building Fund</a>
              <a className="church-button church-button-outline" href="#building-video">Watch the vision</a>
            </div>
          </div>
          <figure className="church-building-photo">
            <div className="church-split-photo church-split-photo--natural" style={{ aspectRatio: `${churchPhotos.congregation.width} / ${churchPhotos.congregation.height}` }}>
              <Image src={churchPhotos.congregation.src} alt="Shanah City worshippers gathered together" fill priority sizes="(max-width: 767px) 100vw, 50vw" style={{ objectPosition: churchPhotos.congregation.position }} />
            </div>
            <figcaption>The Shanah City church family</figcaption>
          </figure>
        </div>
      </section>
      <section className="church-section church-soft" id="building-video" aria-labelledby="building-video-title">
        <div className="church-width church-split">
          <div>
            <h2 id="building-video-title">See the building vision</h2>
            <p>Watch our original campaign video to learn about the property and the dream we are pursuing together.</p>
            <p className="church-building-property">The property is our intended acquisition, not our current worship location. Acquisition remains subject to a successful agreement and closing.</p>
            <div className="church-actions"><a className="church-button church-button-outline" href={buildingCampaign.videoUrl} target="_blank" rel="noopener noreferrer">Watch on YouTube</a></div>
          </div>
          <div className="church-building-video">
            <iframe title="Shanah City Building Fund promotional video" src={`https://www.youtube-nocookie.com/embed/${buildingCampaign.videoId}`} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          </div>
        </div>
      </section>
      <section className="church-section">
        <div className="church-width">
          <h2>What this home could make possible</h2>
          <div className="church-building-impact">
            {impact.map(item => <article key={item.title}><h3>{item.title}</h3><p>{item.text}</p></article>)}
          </div>
        </div>
      </section>
      <section className="church-section church-building-giving" aria-labelledby="building-give-title">
        <div className="church-width church-split">
          <div><h2 id="building-give-title">One gift. Generations of impact.</h2>
            <p>Every gift matters. Join our $100 challenge or give whatever amount you choose through Shanah City's established Building Fund.</p>
            <p>10,000 gifts of $100 would equal our $1,000,000 goal. This is an illustrative target, not a count of gifts received.</p>
          </div>
          <div>
            <div className="church-building-amounts" aria-label="Suggested donation amounts">
              {buildingCampaign.suggestedAmounts.map(amount => <a key={amount} className={`church-button ${amount === 100 ? "" : "church-button-outline"}`} href={buildingGiftUrl(amount)} aria-label={`Give $${amount.toLocaleString("en-US")} to Building Fund`}>${amount.toLocaleString("en-US")}</a>)}
            </div>
            <div className="church-actions"><a className="church-button" href={buildingGiftUrl()}>Choose another amount</a></div>
            <p className="church-building-small">You will continue to the existing secure giving page with Building Fund selected. No payment is taken on this campaign page.</p>
          </div>
        </div>
      </section>
      <section className="church-section">
        <div className="church-width church-split">
          <div>
            <h2>Help us spread the vision</h2>
            <p>Pray with us, share this campaign with friends and family, or partner through the Building Fund.</p>
            <div className="church-actions">
              <a className="church-button" href={buildingShareUrl} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
              <a className="church-button church-button-outline" href={`mailto:${site.giving.financeEmail}?subject=Building%20Fund%20question`}>Contact the finance team</a>
            </div>
          </div>
          <div>
            <h3 className="church-building-question">Is the property already secured?</h3>
            <p>No purchase completion is represented on this page. Our goal is to raise funds toward acquiring a permanent church home, with the Alameda property as the target.</p>
            <h3 className="church-building-question">How will I know how the campaign is progressing?</h3>
            <p>We intend to share verified fundraising updates. For questions about designated gifts or the acquisition, please contact our finance team.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
