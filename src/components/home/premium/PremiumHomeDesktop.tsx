"use client";

import { AppHomePromos } from "@/components/home/AppHomePromos";
import { HomeQuickAccess } from "@/components/home/HomeQuickAccess";
import { MiracleWallHomeSection } from "@/components/home/MiracleWallHomeSection";
import { site } from "@/lib/site";
import { homeTimeGreeting } from "@/lib/home-premium";
import { PrayerHomeBanner } from "@/components/meetings/PrayerHomeBanner";
import { UpperRoomHomeCard } from "@/components/upper-room/UpperRoomHomeCard";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AboutShanahHomeLink } from "@/components/home/premium/AboutShanahHomeLink";

import { UrgentNewsHomeStrip } from "@/components/home/UrgentNewsHomeStrip";
import { PremiumEngagementRail } from "@/components/home/premium/PremiumEngagementRail";
import { PremiumHomeHero } from "@/components/home/premium/PremiumHomeHero";
import { PremiumQuickActions } from "@/components/home/premium/PremiumQuickActions";
import { PremiumUpcomingEvents } from "@/components/home/premium/PremiumUpcomingEvents";
import { PremiumLivePanel } from "@/components/home/premium/PremiumLivePanel";
import { PremiumStayConnected } from "@/components/home/premium/PremiumStayConnected";
import { PremiumStoriesSection } from "@/components/home/premium/PremiumStoriesSection";
import { PremiumSermonSection } from "@/components/home/premium/PremiumSermonSection";
import { PremiumPrayerGive } from "@/components/home/premium/PremiumPrayerGive";
import { PremiumCampusSection } from "@/components/home/premium/PremiumCampusSection";
import { AuthorizedCheckInHomeShortcut } from "@/components/home/DailyEngagementBanners";
import { useAuth } from "@/components/auth/AuthProvider";
import { greetingFirstName } from "@/lib/home-premium-v4";
import type { ChurchSocialImages } from "@/lib/facebook-church-media";
import type { HomeUpcomingEventRow } from "@/lib/home-upcoming-events";
import type { SermonVideo } from "@/lib/youtube-sermons-server";
import type { UrgentAlert } from "@/lib/urgent-alert-types";

type PremiumHomeDesktopProps = {
  publicPhotos?: string[];
  urgentAlerts: UrgentAlert[];
  highlightAlertId?: string | null;
  churchImages: ChurchSocialImages;
  latestSermon: SermonVideo | null;
  upcomingEventRows: HomeUpcomingEventRow[];
};

export function PremiumHomeDesktop({
  publicPhotos = [],
  urgentAlerts,
  highlightAlertId = null,
  churchImages,
  latestSermon,
  upcomingEventRows,
}: PremiumHomeDesktopProps) {
  const { user, loading } = useAuth();
  const firstName = user ? greetingFirstName(user.displayName, user.name) : null;
  const [greeting, setGreeting] = useState("Good Morning");
  useEffect(() => {
    setGreeting(homeTimeGreeting());
  }, []);

  if (!loading && !user) return (
    <main className="mx-auto max-w-[1440px] bg-[#F8F5EF] text-[#2D2418]">
        <div className="px-6 pb-6 pt-6 lg:px-16">
          <PremiumStoriesSection sectionTitle="Stories" />
        </div>
        <section aria-label="Welcome to Shanah City" className="relative isolate flex min-h-[480px] items-end overflow-hidden rounded-2xl bg-[#2D2418] px-6 py-12 sm:px-12 lg:min-h-[620px] lg:px-16 lg:py-20">
          <img src={publicPhotos[0] || churchImages.live} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black/85 via-black/60 to-black/25" />
          <div className="max-w-3xl text-white">
            <p className="mb-2 text-lg font-semibold !text-white">{greeting}</p>
            <p className="mb-5 text-xs font-bold uppercase tracking-[0.2em] !text-[#F2C4B0]">Welcome to Shanah City</p>
            <h1 className="!text-white font-normal tracking-tight leading-[1.06] text-[clamp(2.5rem,6vw,5.5rem)]">Changing lives.<br />To higher levels in God.</h1>
            <p className="mt-6 max-w-xl text-lg !text-white">A place to encounter God, discover purpose and find your family.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={site.visitCTA.href} className="rounded-lg bg-[#A3462E] px-6 py-4 font-semibold !text-white">Plan your visit →</Link>
              <Link href="/live" className="rounded-lg border border-white px-6 py-4 font-semibold !text-white">Watch live</Link>
            </div>
          </div>
        </section>
        <div className="px-6 pt-6 lg:px-16">
          <HomeQuickAccess />
        </div>
        <AppHomePromos>
          <div className="px-6 lg:px-16"><UpperRoomHomeCard /></div>
          {urgentAlerts.length > 0 ? <UrgentNewsHomeStrip alerts={urgentAlerts} highlightAlertId={highlightAlertId} variant="desktop" /> : null}
          <MiracleWallHomeSection className="px-6 lg:px-16" />
          <div className="px-6 lg:px-16">
            <Link href="/fasting-prayer-2027" className="block rounded-lg bg-[#2D2418] p-6 !text-white"><span className="text-xs uppercase tracking-widest">November 30 – December 13</span><h2 className="mt-2 text-2xl !text-white">14 Days of Fasting &amp; Praying into 2027</h2><p>Read the complete daily guide →</p></Link>
          </div>
        </AppHomePromos>
      <nav aria-label="Explore Shanah City" className="grid grid-cols-2 divide-x divide-[#ded5c8] border-b border-[#ded5c8] md:grid-cols-4">
        {[["I'm new here",site.visitCTA.href],["Watch online","/live"],["Find community","/groups"],["Upcoming events","/calendar"]].map(([label,href]) => <Link key={href} href={href} className="p-5 font-semibold !text-[#2D2418] hover:underline">{label} ↗</Link>)}
      </nav>
      <section className="grid items-center gap-8 px-6 py-14 md:grid-cols-2 lg:px-16 lg:py-24">
        <div><p className="text-xs font-bold uppercase tracking-widest !text-[#A3462E]">More than a church</p><h2 className="mt-4 text-4xl font-normal tracking-tight !text-[#2D2418] lg:text-6xl">You belong here.</h2><p className="mt-5 text-lg leading-relaxed !text-[#594D40]">{site.description}</p><Link href="/about" className="mt-6 inline-block font-semibold !text-[#A3462E]">Discover our story →</Link></div>
        {publicPhotos[1] && <img src={publicPhotos[1]} alt="Shanah City community" loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover" />}
      </section>
      <section className="border-y border-[#ded5c8] bg-[#FDFBF9] px-6 py-12 lg:px-16">
        <PremiumUpcomingEvents rows={upcomingEventRows} variant="desktop" />
      </section>
      <section className="grid gap-8 bg-[#2D2418] px-6 py-14 text-white md:grid-cols-2 lg:px-16 lg:py-20">
        <div><p className="text-xs font-bold uppercase tracking-widest !text-[#F2C4B0]">Join us in person</p><h2 className="mt-4 text-4xl font-normal !text-white lg:text-6xl">See you Sunday.</h2><p className="mt-5 text-xl !text-white">Sunday worship · 10 AM</p><p className="mt-2 !text-white">Friday Glory Encounter · 7 PM</p><p className="mt-4 !text-white">{site.address}</p><Link href={site.visitCTA.href} className="mt-6 inline-block rounded-lg bg-[#A3462E] px-6 py-3 font-semibold !text-white">Plan your visit →</Link><a href={site.mapsUrl} className="ml-4 inline-block py-3 underline !text-white">Directions</a></div>
        {publicPhotos[2] && <img src={publicPhotos[2]} alt="Life at Shanah City" loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover" />}
      </section>
      <section className="px-6 py-14 lg:px-16 lg:py-20"><p className="text-xs font-bold uppercase tracking-widest !text-[#A3462E]">Life is better together</p><h2 className="mt-3 text-4xl font-normal !text-[#2D2418] lg:text-6xl">Find your people.</h2><div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{["Men of Legacy","Transformed Women","Flamed Up","Shanah Kids & Teens","Shanah Worship","Power Couples"].map(name=><Link key={name} href="/groups" className="border-b border-[#ded5c8] py-5 text-xl font-semibold !text-[#2D2418]">{name} ↗</Link>)}</div><Link href="/groups" className="mt-6 inline-block font-semibold !text-[#A3462E]">Explore ministries →</Link></section>
      <section className="bg-[#EDD6CA] px-6 py-14 lg:px-16"><PremiumSermonSection video={latestSermon} variant="desktop" /><PremiumLivePanel liveFlyerImage={churchImages.live} variant="desktop" /></section>
      <section className="px-6 py-14 lg:px-16"><h2 className="text-4xl font-normal !text-[#2D2418]">Generosity changes lives.</h2><p className="mt-4 max-w-xl !text-[#594D40]">Partner with us as we reach people and share the love of Christ.</p><Link href="/give" className="mt-6 inline-block rounded-lg bg-[#A3462E] px-6 py-3 font-semibold !text-white">Give online →</Link></section>
      <div className="px-6 pb-12 lg:px-16"><PremiumCampusSection /></div>
      <footer className="bg-[#2D2418] px-6 py-12 text-white lg:px-16"><h2 className="text-3xl !text-white">Shanah City</h2><p className="mt-3 !text-white">{site.tagline}</p><nav aria-label="Church resources" className="mt-8 flex flex-wrap gap-5">{[["About","/about"],["Visit",site.visitCTA.href],["Events","/calendar"],["Sermons","/sermons"],["Privacy","/privacy"],["Terms","/terms"],["SMS Consent","/sms-consent"]].map(([label,href])=><Link key={href} href={href} className="!text-white underline">{label}</Link>)}</nav><p className="mt-6 !text-white">{site.phone} · {site.email}</p></footer>
    </main>
  );

  return (
    <div className="premium-home premium-home--desktop">
      <PremiumStoriesSection sectionTitle="Stories" />
      <PremiumHomeHero variant="desktop" firstName={firstName} />
      <HomeQuickAccess />
      <AppHomePromos>
        <UpperRoomHomeCard />
        <PrayerHomeBanner variant="desktop" />
        {urgentAlerts.length > 0 ? (
          <UrgentNewsHomeStrip
            alerts={urgentAlerts}
            highlightAlertId={highlightAlertId}
            variant="desktop"
          />
        ) : null}
        <Link href="/fasting-prayer-2027" className="block rounded-2xl bg-[#122c54] px-6 py-5 text-white"><span className="text-xs font-semibold uppercase tracking-widest text-amber-200">November 30 – December 13</span><h2 className="mt-2 text-2xl font-semibold">14 Days of Fasting & Praying into 2027</h2><p className="mt-1 text-sm text-slate-200">Read the complete daily guide →</p></Link>
        <MiracleWallHomeSection />
        <PremiumEngagementRail variant="desktop" />
      </AppHomePromos>

      <PremiumQuickActions />

      <div className="premium-home__split">
        <div className="premium-home__split-main">
          <PremiumUpcomingEvents rows={upcomingEventRows} variant="desktop" />
        </div>
        <div className="premium-home__split-aside">
          <PremiumLivePanel liveFlyerImage={churchImages.live} variant="desktop" />
        </div>
      </div>

      <PremiumStayConnected />

      <div className="premium-home__media-row">
        <div className="premium-home__media-main">
          <PremiumSermonSection video={latestSermon} variant="desktop" />
        </div>
        <div className="premium-home__media-aside">
          <PremiumPrayerGive />
        </div>
      </div>

      <AboutShanahHomeLink />

      <PremiumCampusSection />

      <AuthorizedCheckInHomeShortcut />
    </div>
  );
}
