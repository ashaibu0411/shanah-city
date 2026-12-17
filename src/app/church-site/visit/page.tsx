import type { Metadata } from "next";
import { GuestCaptureForm } from "@/components/guest/GuestCaptureForm";
import { ChurchPageIntro, ChurchSectionHeading } from "@/components/church-site/ChurchSiteFrame";
import { churchPhotos } from "@/lib/church-section-artwork";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Plan Your Visit | Shanah City Church",
  description: "Plan your first visit to Shanah City in Aurora. Find service times, location, children's ministry, worship and welcome information.",
  alternates: { canonical: "https://shanahcity.org/visit" },
};

const expectations = [
  { title: "Worship & the Word", body: site.visitInfo.worship },
  { title: "Families are welcome", body: "Shanah Kids and Teens support families and the next generation. Ask our welcome team where to go when you arrive." },
  { title: "Come comfortably", body: "You do not need to know anyone or have everything figured out. Our team can help you find your way." },
];

export default function VisitPage() {
  return (
    <main className="church-interior church-visit">
      <ChurchPageIntro
        eyebrow="Your first visit"
        title="Come as you are. Leave encouraged."
        description="New to Shanah City? From the moment you arrive, our church family would love to make you feel at home."
        image={churchPhotos.connect.src}
        imagePosition={churchPhotos.connect.position}
      />
      <section className="church-section" aria-label="Visiting Shanah City">
        <div className="church-width church-split church-visit-details">
          <div className="church-visit-service">
            <h2>Service times &amp; location</h2>
            <dl className="church-visit-schedule">
              {site.serviceTimes.map(service => (
                <div key={service.day}>
                  <dt>{service.day === "Friday Evenings" ? "Friday — Glory Encounter Service" : service.day}</dt>
                  <dd>{service.time}</dd>
                </div>
              ))}
            </dl>
            <address className="church-visit-address">{site.address}</address>
            <p className="mt-2">{site.visitInfo.duration}</p>
            <div className="church-actions">
              <a className="church-button" href="#plan-a-visit">Plan Your Visit</a>
              <a className="church-button church-button-outline" href={site.mapsUrl} target="_blank" rel="noopener noreferrer">Get Directions</a>
            </div>
          </div>
          <div>
            <ChurchSectionHeading eyebrow="What to expect" title="A Sunday made for everyone." description="Join a diverse church family for heartfelt worship, prayer, biblical teaching, and opportunities to connect." />
            <div className="church-visit-expectations">
              {expectations.map(({ title, body }) => (
                <article key={title}>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section id="plan-a-visit" className="church-section church-soft" aria-label="Plan your visit">
        <div className="church-width church-split church-visit-details">
          <ChurchSectionHeading eyebrow="Let us know you're coming" title="We're excited to meet you." description="If you're planning your first visit, share your details with our welcome team. No church account is required." />
          <div className="church-visit-form"><GuestCaptureForm embedded standalone /></div>
        </div>
      </section>
      <section className="church-section church-dark church-visit-contact">
        <div className="church-width">
          <h2>Questions before Sunday?</h2>
          <p>Our team is ready to help.</p>
          <div className="church-actions"><a className="church-button" href="/contact">Contact Us</a></div>
        </div>
      </section>
    </main>
  );
}
