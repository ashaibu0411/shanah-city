import type { Metadata } from "next";
import { ChurchPageIntro, ChurchSectionHeading } from "@/components/church-site/ChurchSiteFrame";
import { churchPhotos, ministryPhotographs } from "@/lib/church-section-artwork";

export const metadata: Metadata = {
  title: "Ministries | Shanah City Church",
  description:
    "Find your place at Shanah City through worship, children and teens, young adults, men's and women's ministries, prayer and serving.",
  alternates: { canonical: "https://shanahcity.org/ministries" },
};

export default function MinistriesWebsite() {
  return (
    <main className="church-interior">
      <ChurchPageIntro
        eyebrow="Belong. Grow. Serve."
        title="There's a place for you."
        description="Life is better together. Whether you're new to church or ready to take your next step, there's a community waiting to welcome you."
        image={churchPhotos.ministriesIntro.src}
        imagePosition={churchPhotos.ministriesIntro.position}
      />
      <section className="mx-auto max-w-[1210px] px-6 py-20">
        <ChurchSectionHeading
          eyebrow="Get connected"
          title="Find your community."
          description="Our ministries create opportunities for people of all ages to grow in faith and serve with purpose."
        />
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {ministryPhotographs.map((ministry) => (
            <article key={ministry.title} className="overflow-hidden rounded-[26px] border border-slate-200 bg-white">
              <div className="church-ministry-photo" style={{ aspectRatio: `${ministry.width} / ${ministry.height}` }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ministry.image}
                  alt=""
                  width={ministry.width}
                  height={ministry.height}
                />
              </div>
              <div className="p-7">
                <p className="text-xs font-extrabold uppercase tracking-[0.17em] text-[#0a77ad]">{ministry.subtitle}</p>
                <h3 className="mt-3 font-display text-2xl font-semibold">{ministry.title}</h3>
                <p className="mt-3 min-h-[72px] text-sm leading-7 text-slate-600">{ministry.body}</p>
                <a href="/contact" className="mt-6 inline-flex border-b-2 border-[#106c9a] pb-1 text-sm font-bold text-[#096392]">
                  Ask about joining
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="bg-[#161616] px-6 py-16 text-center text-white">
        <h2 className="font-display text-3xl font-semibold">Ready to get connected?</h2>
        <p className="mt-4 text-white/90">Tell our team which ministry interests you.</p>
        <a href="/contact" className="mt-7 inline-flex rounded-full bg-[#f2d19a] px-7 py-3.5 text-sm font-extrabold text-[#0b3554]">
          Connect With Us
        </a>
      </section>
    </main>
  );
}
