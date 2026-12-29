import type { Metadata } from "next";
import { SaveChurchContact } from "@/components/communications/SaveChurchContact";
import { ChurchPageIntro, ChurchSectionHeading } from "@/components/church-site/ChurchSiteFrame";
import { WebsiteContactForm } from "@/components/church-site/WebsiteContactForm";
import { site } from "@/lib/site";
import { churchPhotos, ministryPhotographs } from "@/lib/church-section-artwork";
import "./contact.css";

export const metadata: Metadata = {
  title: "Contact Us | Shanah City Church",
  description: "Reach Shanah City Church in Aurora, Colorado. Contact information, service times and directions.",
  alternates: { canonical: "https://shanahcity.org/contact" },
};

export default async function ContactWebsite({ searchParams }: { searchParams: Promise<{ ministry?: string | string[] }> }) {
  const { ministry } = await searchParams;
  // Only canonical public ministry names may prefill the editable subject.
  const selected = typeof ministry === "string" ? ministryPhotographs.find(item => item.title === ministry) : undefined;
  const initialSubject = selected ? `Joining ${selected.title}` : "";
  return (
    <main className="church-interior">
      <ChurchPageIntro
        eyebrow="We're here for you"
        title="Let's connect."
        description="Questions, prayer requests, or planning your first Sunday? We would love to hear from you."
        image={churchPhotos.congregation.src}
        imagePosition={churchPhotos.congregation.position}
      />
      <section className="church-contact-body mx-auto grid max-w-[1210px] gap-12 px-6 py-20 lg:grid-cols-2">
        <div>
          <ChurchSectionHeading
            eyebrow="Get in touch"
            title="We'd love to hear from you."
            description="Use the form for administration, finance, partnerships, and general questions. First-time Sunday visitors can also share details on Plan Your Visit."
          />
          <div className="church-contact-details mt-9 space-y-7 text-base">
            <div>
              <h3 className="font-extrabold">Email</h3>
              <a className="mt-1 block text-[#076c9e] underline underline-offset-4" href={`mailto:${site.email}`}>
                {site.email}
              </a>
            </div>
            <div>
              <h3 className="font-extrabold">Phone</h3>
              <a href={`tel:${site.phone}`} className="mt-1 block text-[#076c9e] underline underline-offset-4">
                {site.phone}
              </a>
            </div>
            <SaveChurchContact variant="website" />
            <div>
              <h3 className="font-extrabold">Office hours</h3>
              <p className="mt-1 text-slate-600">{site.officeHours}</p>
            </div>
          </div>
        </div>
        <div id="contact-form" className="min-w-0 scroll-mt-28">
          <WebsiteContactForm key={initialSubject} initialSubject={initialSubject} />
        </div>
      </section>
      <section className="mx-auto max-w-[1210px] px-6 pb-20">
        <div className="church-contact-location rounded-[28px] bg-[#ebebeb] p-8 sm:p-10">
          <h2 className="font-display text-3xl font-bold">Come worship with us.</h2>
          <p className="mt-5 leading-7 text-slate-700">{site.address}</p>
          {site.serviceTimes.map((s) => (
            <p key={s.day} className="mt-4 text-sm text-slate-700">
              <strong>{s.day}</strong>
              <span className="block">{s.time}</span>
            </p>
          ))}
          <a
            href={site.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="church-cta-v4 mt-7 inline-flex rounded-full bg-[#076797] px-6 py-3.5 text-sm font-extrabold text-white"
          >
            Open Directions
          </a>
          <div className="mt-8 border-t border-[#ccdce6] pt-6">
            <h3 className="font-bold">Follow Shanah City</h3>
            <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold text-[#163ea0]">
              <a href={site.social.facebook[0].url} target="_blank" rel="noopener noreferrer">
                Facebook
              </a>
              <a href={site.social.instagram[0].url} target="_blank" rel="noopener noreferrer">
                Instagram
              </a>
              <a href={site.social.youtube} target="_blank" rel="noopener noreferrer">
                YouTube
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}