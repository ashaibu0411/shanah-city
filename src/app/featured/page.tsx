import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { buildingCampaign, buildingGiftUrl } from "@/lib/building-campaign";
import { featuredGiftAmount, featuredGiftCount, featuredGiftHref } from "@/lib/featured-campaign";
import { FeaturedShareActions } from "@/components/featured/FeaturedShareActions";
import styles from "@/components/featured/featured.module.css";

export const metadata: Metadata = { title: "Featured — Going Home" };

export default function FeaturedPage() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Featured</h1>
      </header>
      <article className={styles.campaign} aria-labelledby="going-home-title">
        <div className={styles.hero}>
          <div className={styles.heroCopy}>
            <p className={styles.theme}>{buildingCampaign.theme}</p>
            <h2 id="going-home-title">Going<br />home.</h2>
            <p className={styles.heroSubtitle}>A permanent home.<br />A future home for generations.</p>
          </div>
          <figure className={styles.photo}>
            <Image
              src={buildingCampaign.image.src}
              alt={buildingCampaign.image.alt}
              width={buildingCampaign.image.width}
              height={buildingCampaign.image.height}
              sizes="(min-width: 1024px) 46vw, 100vw"
              priority
            />
            <figcaption>Vision rendering of our proposed future home.</figcaption>
          </figure>
        </div>
        <div className={styles.challenge}>
          <div>
            <h3 className={styles.projectTitle}><span className={styles.projectAmount}>$100</span> <span>giving project</span></h3>
            <p>One gift can help make room for worship, families and the next generation. Together, we can pursue a permanent home for Shanah City.</p>
          </div>
          <div className={styles.equation}>
            <div><strong>{featuredGiftCount.toLocaleString("en-US")}</strong><span>gifts of ${featuredGiftAmount}</span></div>
            <div><strong>{buildingCampaign.goalLabel}</strong><span>fundraising goal</span></div>
          </div>
          <p className={styles.note}>An illustrative target, not a count of gifts received.</p>
          <div className={styles.giveActions}>
            <Link className={styles.give} href={featuredGiftHref}>Give $100 <span aria-hidden="true">→</span></Link>
            <Link className={styles.other} href={buildingGiftUrl()}>Give another amount</Link>
          </div>
          <a className={styles.shareJump} href="#featured-share-title">Share the $100 project <span aria-hidden="true">↓</span></a>
        </div>
      </article>
      <FeaturedShareActions />
      <section className={styles.learn}>
        <div>
          <h2>Building for generations.</h2>
          <p>See the proposed Alameda property, learn about the campaign and watch the building vision.</p>
        </div>
        <a href={buildingCampaign.path}>Explore the Building Fund <span aria-hidden="true">→</span></a>
      </section>
    </div>
  );
}
