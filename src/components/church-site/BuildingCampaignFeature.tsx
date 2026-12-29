import Image from "next/image";
import { buildingCampaign, buildingGiftUrl } from "@/lib/building-campaign";

// Homepage-only, recipient-free WhatsApp share link. Reuse the campaign's canonical URL.
const homepageBuildingShareUrl = "https://wa.me/?text=" + encodeURIComponent([
  "Help us build a permanent home for Shanah City Church in Aurora, Colorado!",
  "We are believing God for $1 million to create a space for worship, families, children and future generations. Together, 10,000 gifts of $100 can make this vision possible.",
  "Give, pray or share our vision.",
  buildingCampaign.canonical,
].join("\n\n"));

/** Leadership-provided concept artwork, not a claim of property ownership. */
export function BuildingCampaignFeature() {
  return (
    <section className="church-section church-building-feature" aria-labelledby="building-feature-title">
      <div className="church-width church-split">
        <div>
          <p className="church-building-kicker">{buildingCampaign.theme}</p>
          <h2 id="building-feature-title"><span>A permanent home.</span>{" "}<span>A future for</span>{" "}<span>generations.</span></h2>
          <p>Help Shanah City pursue a permanent church home on East Alameda Parkway in Aurora. Together we can make room for worship, children, families and our community.</p>
          <p className="church-building-goal">{buildingCampaign.goalLabel}<span>Fundraising goal</span></p>
          <div className="church-building-challenge" aria-labelledby="building-challenge-title">
            <h3 id="building-challenge-title">Join the $100 Challenge</h3>
            <p className="church-building-challenge-math">10,000 gifts × $100</p>
            <p>One million dollars. One permanent home. Together, we can make a lasting impact for generations.</p>
            <p>Every gift matters. Join our $100 challenge or give whatever amount you choose through Shanah City's Building Fund.</p>
            <p className="church-building-challenge-note">10,000 gifts of $100 would equal our $1,000,000 goal. This is an illustrative target, not a count of gifts received.</p>
            <div className="church-actions">
              <a className="church-button" href={buildingGiftUrl(100)}>Give $100</a>
              <a className="church-button church-button-outline" href={buildingGiftUrl()}>Give another amount</a>
              <a className="church-button church-building-whatsapp" href={homepageBuildingShareUrl} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
            </div>
          </div>
          <div className="church-actions">
            <a className="church-button church-button-outline" href={buildingCampaign.path}>Explore the building vision</a>
          </div>
        </div>
        <figure className="church-building-photo">
          <Image className="church-building-vision-image" src={buildingCampaign.image.src} alt={buildingCampaign.image.alt} width={buildingCampaign.image.width} height={buildingCampaign.image.height} sizes="(max-width: 767px) 100vw, 50vw" />
          <figcaption>{buildingCampaign.image.caption}</figcaption>
        </figure>
      </div>
    </section>
  );
}
