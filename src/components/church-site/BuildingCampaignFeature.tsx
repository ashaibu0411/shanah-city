import Image from "next/image";
import { buildingCampaign, buildingGiftUrl } from "@/lib/building-campaign";
import { churchPhotos } from "@/lib/church-section-artwork";

/** Approved community photography, not a depiction of the proposed property. */
export function BuildingCampaignFeature() {
  return (
    <section className="church-section church-building-feature" aria-labelledby="building-feature-title">
      <div className="church-width church-split">
        <div>
          <p className="church-building-kicker">{buildingCampaign.theme}</p>
          <h2 id="building-feature-title">A permanent home. A future for generations.</h2>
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
            </div>
          </div>
          <div className="church-actions">
            <a className="church-button church-button-outline" href={buildingCampaign.path}>Explore the building vision</a>
          </div>
        </div>
        <figure className="church-building-photo">
          <div className="church-split-photo church-split-photo--natural" style={{ aspectRatio: `${churchPhotos.congregation.width} / ${churchPhotos.congregation.height}` }}>
            <Image src={churchPhotos.congregation.src} alt="The Shanah City congregation gathered together" fill sizes="(max-width: 767px) 100vw, 50vw" style={{ objectPosition: churchPhotos.congregation.position }} />
          </div>
          <figcaption>Our Shanah City church family</figcaption>
        </figure>
      </div>
    </section>
  );
}
