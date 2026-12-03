import Link from "next/link";
import Image from "next/image";
import { AboutFlipCard, AboutFlipGrid } from "@/components/about/AboutFlipCard";
import { AboutScriptureCite, AboutScriptureProvider } from "@/components/about/AboutScriptureCite";
import "./about-identity.css";
import { splitBeliefReferences } from "@/lib/about-scripture";
import { getGalleryPhotos } from "@/lib/gallery-server";
import { getGalleryVisibility } from "@/lib/gallery-types";
import { aboutHeroImage, aboutStoryImage } from "@/lib/church-section-artwork";
import { getPhotoDisplayUrl, isExternalPhotoUrl, isPrivatePhotoUrl } from "@/lib/gallery-utils";
import { leadership, site } from "@/lib/site";

const values = [
  { name: "Jesus at the center", statement: "At the center of everything is Jesus.", detail: "We exalt Christ in our worship, preaching, decisions, and daily lives." },
  { name: "Life in the Holy Spirit", statement: "We believe in speaking, praying, and the interpretation of tongues.", detail: "We welcome the gifts of the Spirit and seek to exercise them with biblical order, discernment, and love." },
  { name: "Unselfish love", statement: "We glorify God by unselfishly loving each other.", detail: "People matter to God, so they matter to us. We serve with compassion and treat one another with dignity." },
  { name: "Excellence", statement: "We autograph our work with excellence.", detail: "We steward our gifts, time, and responsibilities faithfully as worship to God." },
  { name: "World changers", statement: "We are world changers.", detail: "We raise disciples whose faith makes a meaningful difference in their homes, workplaces, communities, and nations." },
  { name: "Barrier breakers", statement: "We are barrier breakers.", detail: "In Christ, we pursue courage, reconciliation, and hope beyond limits, backgrounds, and circumstances." },
  { name: "Multiplication", statement: "We multiply the bread.", detail: "Like Jesus feeding the multitude, we bring what we have to God and share generously so more lives are blessed." },
  { name: "Teachability and honor", statement: "We love knowledge, instruction, and respect.", detail: "We grow through Scripture, wise counsel, correction, humility, and mutual honor." },
  { name: "Unity", statement: "We live together in unity.", detail: "We are one spiritual family, strengthened by different gifts, cultures, generations, and experiences." },
  { name: "Gratitude", statement: "We appreciate our own and believe gratitude is the best attitude.", detail: "We celebrate people, acknowledge God's goodness, and make thanksgiving part of our culture." },
];

const beliefs = [
  { title: "The One True God", reference: "Deuteronomy 6:4; Matthew 28:19", description: "We believe in one eternal God, revealed as Father, Son, and Holy Spirit, worthy of all worship, trust, and obedience." },
  { title: "The Deity of Jesus", reference: "John 1:1–14; Colossians 2:9", description: "Jesus Christ is fully God and fully man. Through His sinless life, sacrificial death, and bodily resurrection, He reveals the Father and reconciles us to God." },
  { title: "The Salvation of Man", reference: "Ephesians 2:8–9; Romans 10:9–10", description: "Salvation is God's gift of grace received through repentance and faith in Jesus Christ, not something we earn through our works." },
  { title: "The Baptism of the Holy Spirit", reference: "Acts 1:8; Acts 2:1–4", description: "We believe the Holy Spirit empowers believers for holy living, bold witness, prayer, and service, and that His gifts remain relevant to the church today." },
  { title: "Speaking, Praying, and Interpretation of Tongues", reference: "1 Corinthians 12:7–11; 1 Corinthians 14:13, 26–33", description: "We believe in the biblical gifts of tongues and interpretation. In gathered worship, spiritual gifts should operate with love, discernment, and order to strengthen the church." },
  { title: "Laying of Hands and the Slaying in the Holy Spirit", reference: "Acts 8:17; Acts 19:6; John 18:6", description: "We believe in prayer and the laying on of hands as biblical expressions of ministry, blessing, and impartation. We also recognize that people may respond physically to encounters with the Holy Spirit, sometimes described as being overcome or falling under His power. Such experiences are not the measure of someone's salvation or spiritual maturity." },
  { title: "Communion", reference: "Luke 22:19–20; 1 Corinthians 11:23–26", description: "We observe the Lord's Supper in remembrance of Jesus Christ, proclaiming His death and celebrating the new covenant secured by His blood." },
  { title: "Sanctification", reference: "1 Thessalonians 4:3; 2 Corinthians 3:18", description: "Through the Word and the Holy Spirit, God continually transforms believers in character, holiness, love, and likeness to Jesus Christ." },
];

const pillars = [
  {
    number: "01",
    title: "ReBirthing",
    subtitle: "New Life in Christ",
    body: "Bringing people into a new relationship with God, discovering their spiritual identity and experiencing the transforming power of salvation.",
    icon: "sprout" as const,
    refs: ["John 3:3", "2 Corinthians 5:17"],
  },
  {
    number: "02",
    title: "ReClaiming",
    subtitle: "Rediscovering Identity and Purpose",
    body: "Empowering people to reclaim their God-given identity, walk in spiritual authority, overcome limitations and fulfill their divine purpose.",
    icon: "shield" as const,
    refs: ["Ephesians 2:10", "1 Peter 2:9"],
  },
  {
    number: "03",
    title: "ReStoring",
    subtitle: "Wholeness and Restoration",
    body: "Restoring lives, strengthening families and nurturing spiritual, physical and emotional well-being through the grace and power of God.",
    icon: "heart" as const,
    refs: ["Joel 2:25", "3 John 1:2"],
  },
];

function AboutIdentityIcon({ name }: { name: (typeof pillars)[number]["icon"] }) {
  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "sprout") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="about-identity-icon">
        <path {...stroke} d="M12 21V10" />
        <path {...stroke} d="M12 14c0-3.1 2.3-5.2 5.4-5.2-.3 3.1-2.3 5.2-5.4 5.2z" />
        <path {...stroke} d="M12 16.4c0-2.5-2-4.3-4.7-4.3.3 2.6 1.9 4.3 4.7 4.3z" />
      </svg>
    );
  }
  if (name === "shield") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="about-identity-icon">
        <path {...stroke} d="M12 3.4 19 6.1v5.3c0 4.1-2.7 7-7 8.5-4.3-1.5-7-4.4-7-8.5V6.1L12 3.4z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="about-identity-icon">
      <path {...stroke} d="M12 9.1c-.6-1.3-2.2-1.8-3.3-.8-.9.8-1 2.1-.3 3L12 15.2l3.6-3.9c.7-.9.6-2.2-.3-3-1.1-1-2.7-.5-3.3.8z" />
      <path {...stroke} d="M3.8 14.2c1.1 1.2 2.2 2.1 3.4 2.6" />
      <path {...stroke} d="M5.2 16.2c.5 1.5 1.6 2.6 3.2 3.2" />
      <path {...stroke} d="M20.2 14.2c-1.1 1.2-2.2 2.1-3.4 2.6" />
      <path {...stroke} d="M18.8 16.2c-.5 1.5-1.6 2.6-3.2 3.2" />
    </svg>
  );
}

const initiatives = [
  { title: "Children and youth", detail: "A long-term desire to support the next generation through discipleship, safe learning environments, and family-centered programs." },
  { title: "After-school support", detail: "Exploring opportunities for tutoring, mentoring, and enrichment in partnership with families and the wider community." },
  { title: "Family and housing support", detail: "Seeking appropriate partnerships and practical pathways to assist individuals and families facing difficult circumstances." },
  { title: "Vocational development", detail: "Envisioning skills training, mentoring, and opportunities that help people grow in confidence, stability, and purpose." },
];

const anchorClass = "inline-flex min-h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-[var(--sc-warm-border)] bg-[var(--sc-warm-surface)] px-3 py-2 text-[13px] font-semibold text-[var(--sc-warm-ink)] transition hover:opacity-80 sm:min-h-11 sm:px-4 sm:py-2.5 sm:text-sm";
const sectionClass = "min-w-0 scroll-mt-24 border-b border-[#ded5c8] py-7 sm:py-10";

export async function AboutPageView({ website = false }: { website?: boolean } = {}) {
  const photos = await getGalleryPhotos().catch(() => []);
  const community = photos.filter((photo) => getGalleryVisibility(photo) === "public" && photo.album === "Community" && !isExternalPhotoUrl(photo.url) && !isPrivatePhotoUrl(photo.url) && Boolean(getPhotoDisplayUrl(photo))).slice(0, 3);
  const hero = community[0];
  const story = community[1];
  const fellowship = community[2];
  return (
    <main className="mx-auto w-full min-w-0 max-w-4xl px-2 pb-32 pt-3 sm:px-6 sm:pt-8" style={{ fontFamily: "var(--sc-brand-font, inherit)", color: "var(--sc-warm-ink, #2d2418)", background: "var(--sc-warm-bg, #f7f4ee)" }}>
      <header className="relative overflow-hidden pb-5 sm:pb-8">
        <div className="relative mb-5 aspect-[16/10] overflow-hidden rounded-2xl sm:aspect-[16/7]">{hero ? <img src={getPhotoDisplayUrl(hero)} alt={hero.title} className="h-full w-full object-cover object-center" /> : <Image src={aboutHeroImage} alt="Shanah City congregation" fill priority sizes="(max-width: 768px) 100vw, 896px" className="object-cover object-[center_32%]" />}</div>
        <div className="relative max-w-3xl">
          <p className="text-xs font-extrabold uppercase tracking-[0.23em] text-[var(--sc-warm-action)]">Discover Shanah City</p>
          <h1 className="mt-3 break-words text-[clamp(2rem,8vw,3rem)] font-normal leading-[1.14] tracking-tight sm:mt-4 sm:text-5xl lg:text-6xl">Our Story. Our Faith. Our Purpose.</h1>
          <p className="mt-3 text-base font-semibold leading-6 text-[var(--sc-warm-ink)] sm:mt-5 sm:text-xl">{site.tagline}</p>
          <p className="mt-3 max-w-2xl text-[16px] leading-7 text-[var(--sc-warm-muted)] sm:text-base sm:leading-8">A Christ-centered, Spirit-empowered church family being transformed by His glory and called to make His love visible in our communities and beyond.</p>
          <nav aria-label="Explore About Shanah City" className="-mx-1 mt-5 flex gap-2 overflow-x-auto px-1 pb-2 sm:flex-wrap">
            <a className={anchorClass} href="#our-story">Our story</a>
            <a className={anchorClass} href="#meaning-of-shanah">The word Shanah</a>
            <a className={anchorClass} href="#mission-vision">Mission & vision</a>
            <a className={anchorClass} href="#pillars">Three pillars</a>
            <a className={anchorClass} href="#core-values">Core values</a>
            <a className={anchorClass} href="#beliefs">What we believe</a>
            <a className={anchorClass} href="#community">Community</a>
            <a className={anchorClass} href="#leadership">Leadership</a>
          </nav>
        </div>
      </header>

      <section id="our-story" className={sectionClass}>
        <p className="text-sm font-extrabold uppercase tracking-[0.15em] text-[var(--sc-warm-action)]">Established October 1, 2017 · Denver, Colorado</p>
        <h2 className="mt-2 text-[1.55rem] font-extrabold leading-tight tracking-tight sm:mt-3 leading-tight sm:text-4xl">A calling that became a city</h2>
        <div className="mt-4 grid min-w-0 gap-5 text-[15px] leading-7 text-[var(--sc-warm-muted)] sm:mt-6 sm:gap-7 sm:text-base sm:leading-8 ">
          <div className="space-y-4 sm:space-y-5">
            <p>Shanah City began on October 1, 2017, in Denver, Colorado, through what its founders, <strong>Apostle Zaq Nombre and Lady Nayram Nombre</strong>, believe was a divine call to establish a Christ-centered ministry. The church was originally known as <strong>Shanah International Center</strong>.</p>
            <p>During a worship service, the ministry received a defining prophetic word: <strong>“Out of you shall come a city.”</strong> That word enlarged the vision beyond a gathering or a building. It spoke of people being raised, families being strengthened, disciples being equipped, and a spiritual community whose influence would extend beyond its walls. In response, the ministry became known as <strong>Shanah City</strong>.</p>
            <p>What began as an act of faith continues as a commitment to introduce people to Jesus Christ, help believers mature in Him, cultivate authentic fellowship, and serve our neighbors with compassion. Shanah City is a diverse, family-oriented, non-denominational charismatic church rooted in the Word of God and dependent on the Holy Spirit.</p>
          </div>
          {story ? (
            <div className="relative aspect-[16/10] overflow-hidden rounded-2xl">
              <img src={getPhotoDisplayUrl(story)} alt={story.title} loading="lazy" className="h-full w-full object-cover object-center" />
            </div>
          ) : (
            <div className="relative mx-auto aspect-[4/5] w-full max-w-xl overflow-hidden rounded-2xl">
              <Image src={aboutStoryImage} alt="Worship at Shanah City" fill sizes="(max-width: 768px) 100vw, 576px" className="object-cover object-center" />
            </div>
          )}
        </div>
      </section>

      <section id="meaning-of-shanah" className={sectionClass}>
        <div className="rounded-2xl border border-[var(--sc-warm-border)] bg-[var(--sc-warm-surface)] p-4 sm:p-7">
          <p className="text-xs font-extrabold uppercase tracking-[0.15em] text-[var(--sc-warm-action)]">The word Shanah</p>
          <p className="mt-3 font-display text-4xl font-bold text-[var(--sc-warm-ink)] sm:text-5xl" lang="he" dir="rtl">שָׁנָה</p>
          <h2 className="mt-3 text-[1.55rem] font-extrabold leading-tight text-[var(--sc-warm-ink)] sm:text-3xl">Every Season Must Produce Transformation</h2>
          <div className="mt-5 max-w-4xl space-y-4 text-[15px] leading-7 text-[var(--sc-warm-muted)] sm:space-y-5 sm:text-base sm:leading-8">
            <p>The name <strong>Shanah</strong> comes from the Hebrew word <span lang="he">שָׁנָה</span> (<em>shanah</em>), meaning <strong>“year.”</strong> Beyond its reference to a period of time, the word carries profound spiritual significance for our ministry—one rooted in the principles of cycles, renewal, repetition, and change.</p>
            <p>A year represents a complete cycle, a journey from its beginning to its end. Yet at Shanah City, we believe that a year is more than the passing of twelve months. It is an opportunity for divine transformation.</p>
            <p>The Hebrew word <em>shanah</em> is associated with the idea of repetition, while a related Hebrew verb expresses the idea of change. Together, these concepts beautifully illustrate the spiritual conviction behind our name: <strong>although seasons may repeat, our lives should not remain the same.</strong></p>
            <p>We believe that when a person walks with God through a complete season, that journey should produce growth, maturity, renewal, and transformation. What begins at one level should not end at the same level. Every encounter with God's presence, every revelation of His Word, and every experience of His grace should move us closer to the image and likeness of Jesus Christ.</p>
            <p className="rounded-xl border-l-4 border-[var(--sc-warm-action)] bg-[var(--sc-warm-surface)] px-4 py-4 text-base font-bold leading-7 text-[var(--sc-warm-ink)] sm:px-6 sm:text-lg">We may go through another cycle, but we must not remain at the same level.</p>
            <p>Our journey is not simply from one year to another, but from one level of glory to another. We believe God calls His people to continual transformation—spiritually, personally, and in the impact they make upon their families, communities, and nations.</p>
            <p>This conviction is anchored in <strong>2 Corinthians 3:18</strong>, which declares that we are being transformed into the image of Christ <em>“from glory to glory.”</em></p>
            <p className="font-semibold text-[var(--sc-warm-ink)]">At Shanah City, we do not merely count the years; we believe every season with God should count toward our transformation.</p>
          </div>
        </div>
      </section>

      <AboutScriptureProvider>
      <section id="mission-vision" className={`${sectionClass} about-identity`}>
        <h2 className="about-identity-kicker">Our mission</h2>
        <p className="about-identity-headline">Changing lives to higher levels in God.</p>
        <p className="about-identity-body">We lead people into a growing relationship with Jesus Christ through biblical teaching, Spirit-led worship, prayer, discipleship, and authentic Christian community.</p>
        <p className="about-identity-body">Through ReBirthing, ReClaiming, and ReStoring, we progressively transform lives, empowering individuals to experience spiritual, physical, and emotional growth in God.</p>
        <figure className="about-identity-quote">
          <figcaption>
            <AboutScriptureCite reference="Romans 12:2" version="AMPC" label="Romans 12:2 (AMPC)" />
          </figcaption>
          <blockquote>“But be transformed (changed) by the [entire] renewal of your mind…”</blockquote>
        </figure>

        <h2 className="about-identity-kicker about-identity-next">Our vision</h2>
        <p className="about-identity-headline">A transformed people who transform their world.</p>
        <p className="about-identity-body">We envision a thriving spiritual family that reveals the glory of Christ, equips disciples to live out their God-given purpose, strengthens families, and raises people who bring hope and positive influence to their communities and the nations.</p>
        <figure className="about-identity-quote">
          <figcaption>
            <AboutScriptureCite reference="2 Corinthians 3:18" label="2 Corinthians 3:18 (KJV)" />
          </figcaption>
          <blockquote>“But we all, with open face beholding as in a glass the glory of the Lord, are changed into the same image from glory to glory, even as by the Spirit of the Lord.”</blockquote>
        </figure>
      </section>

      <section id="pillars" className={`${sectionClass} about-identity`}>
        <h2 className="about-identity-kicker">Our three pillars of transformation</h2>
        <ol className="about-pillars">
          {pillars.map((pillar) => (
            <li key={pillar.title} className="about-pillar">
              <div className="about-pillar-mark">
                <AboutIdentityIcon name={pillar.icon} />
                <span className="about-pillar-number">{pillar.number}</span>
              </div>
              <h3>{pillar.title}</h3>
              <p className="about-pillar-subtitle">{pillar.subtitle}</p>
              <p>{pillar.body}</p>
              <p className="about-pillar-refs">
                {pillar.refs.map((reference, index) => (
                  <span key={reference}>
                    {index > 0 ? " · " : null}
                    <AboutScriptureCite reference={reference} />
                  </span>
                ))}
              </p>
            </li>
          ))}
        </ol>
      </section>
      </AboutScriptureProvider>

      <section id="community" className={sectionClass}>
        {fellowship && <div className="mb-5 aspect-[16/10] overflow-hidden rounded-2xl"><img src={getPhotoDisplayUrl(fellowship)} alt={fellowship.title} loading="lazy" className="h-full w-full object-cover object-center" /></div>}
        <p className="text-sm font-extrabold uppercase tracking-[0.15em] text-[var(--sc-warm-action)]">Faith beyond Sunday</p>
        <h2 className="mt-2 text-[1.55rem] font-extrabold leading-tight tracking-tight sm:mt-3 sm:text-4xl">A church for the community</h2>
        <p className="mt-4 max-w-4xl text-[15px] leading-7 text-[var(--sc-warm-muted)] sm:mt-5 sm:text-base sm:leading-8">We believe the church is called not only to gather in worship but also to be present where people live, learn, work, and raise their families. We want children to flourish, parents to find support, young adults to discover purpose, and neighbors to experience the love of Christ in ways they can recognize and receive.</p>
        <p className="mt-3 max-w-4xl text-[15px] leading-7 text-[var(--sc-warm-muted)] sm:mt-4 sm:text-base sm:leading-8">As we grow, Shanah City is <strong>exploring and developing</strong> community-focused initiatives, including the opportunities below. These describe our direction and aspirations; they are <strong>not claims that every program is currently operating</strong>. We intend to build responsibly through capable leaders, appropriate safeguards, community listening, and trusted partnerships.</p>
        <div className="mt-5 grid gap-3 sm:mt-7 sm:grid-cols-2 sm:gap-4">
          {initiatives.map((item) => (
            <article key={item.title} className="rounded-xl border border-[var(--sc-warm-border)] bg-[var(--sc-warm-surface)] p-4 sm:rounded-2xl sm:p-6">
              <h3 className="text-lg font-extrabold text-[var(--sc-warm-ink)]">{item.title}</h3>
              <p className="mt-2 text-base leading-7 text-[var(--sc-warm-muted)]">{item.detail}</p>
            </article>
          ))}
        </div>
        <p className="mt-5 rounded-xl border-l-4 border-[var(--sc-warm-action)] bg-[var(--sc-warm-surface)] px-4 py-4 text-[15px] sm:mt-6 sm:px-5 sm:text-base leading-7 text-[var(--sc-warm-muted)]">Our hope is that every person we serve will be encouraged to discover their God-given worth, grow in stability and purpose, and contribute meaningfully to the community around them.</p>
      </section>

      <section id="core-values" className={sectionClass}>
        <p className="text-sm font-extrabold uppercase tracking-[0.15em] text-[var(--sc-warm-action)]">The culture we cultivate</p>
        <h2 className="mt-2 text-[1.55rem] font-extrabold leading-tight tracking-tight sm:mt-3 sm:text-4xl">Our creed & core values</h2>
        <p className="mt-3 text-[15px] leading-7 text-[var(--sc-warm-muted)] sm:mt-4 sm:text-base sm:leading-8">These ten convictions shape how we worship, lead, serve, relate to one another, and represent Christ wherever we go. Tap any value to explore its meaning.</p>
        <AboutFlipGrid>
          {values.map((value, index) => (
            <li key={value.name} className="min-w-0">
              <AboutFlipCard
                tone="values"
                number={String(index + 1).padStart(2, "0")}
                title={value.name}
                explanation={
                  <>
                    <p className="font-semibold">{value.statement}</p>
                    <p className="mt-2">{value.detail}</p>
                  </>
                }
              />
            </li>
          ))}
        </AboutFlipGrid>
      </section>

      <section id="beliefs" className={sectionClass}>
        <p className="text-sm font-extrabold uppercase tracking-[0.15em] text-[var(--sc-warm-action)]">Rooted in the Word</p>
        <h2 className="mt-2 text-[1.55rem] font-extrabold leading-tight tracking-tight sm:mt-3 sm:text-4xl">Our foundational beliefs</h2>
        <p className="mt-3 text-[15px] leading-7 text-[var(--sc-warm-muted)] sm:mt-4 sm:text-base sm:leading-8">We are a Bible-believing, Christ-centered, Spirit-empowered church. These eight foundations summarize central truths we teach and practice. Open any topic to explore the explanation and Scripture references.</p>
        <AboutScriptureProvider>
          <AboutFlipGrid>
            {beliefs.map((belief, index) => (
              <li key={belief.title} className="min-w-0">
                <AboutFlipCard
                  tone="beliefs"
                  number={String(index + 1).padStart(2, "0")}
                  title={belief.title}
                  explanation={<p>{belief.description}</p>}
                  footer={
                    <p>
                      Explore in Scripture:{" "}
                      {splitBeliefReferences(belief.reference).map((reference, refIndex) => (
                        <span key={reference}>
                          {refIndex > 0 ? "; " : null}
                          <AboutScriptureCite reference={reference} />
                        </span>
                      ))}
                    </p>
                  }
                />
              </li>
            ))}
          </AboutFlipGrid>
        </AboutScriptureProvider>
      </section>

      <section id="leadership" className={sectionClass}>
        <div className="relative mb-5 aspect-[16/10] overflow-hidden rounded-2xl"><Image src="/home/pastor-portrait-ministry.jpg" alt="Ministry at Shanah City" fill sizes="(max-width: 768px) 100vw, 896px" className="object-cover object-[center_20%]" /></div>
        <p className="text-sm font-extrabold uppercase tracking-[0.15em] text-[var(--sc-warm-action)]">Servant leadership</p>
        <h2 className="mt-2 text-[1.55rem] font-extrabold leading-tight tracking-tight sm:mt-3 sm:text-4xl">People called to serve</h2>
        <p className="mt-3 text-[15px] leading-7 text-[var(--sc-warm-muted)] sm:mt-4 sm:text-base sm:leading-8">Apostle Zaq Nombre and Lady Nayram Nombre founded Shanah City in faith and continue to encourage a culture of Christ-centered leadership, discipleship, and compassionate service. Ministry leaders and volunteers help carry this calling into every area of church life.</p>
        <div className="mt-4 grid gap-2.5 sm:mt-6 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
          {leadership.map((leader) => (
            <div key={leader.name} className="rounded-xl border border-[var(--sc-warm-border)] bg-[var(--sc-warm-surface)] px-4 py-3 sm:p-4">
              <p className="text-base font-bold text-[var(--sc-warm-ink)]">{leader.name}</p>
              <p className="mt-1 text-sm leading-6 text-[var(--sc-warm-muted)]">{leader.role}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-[var(--sc-warm-soft)] px-5 py-7 sm:rounded-[1.65rem] text-[var(--sc-warm-ink)] sm:p-10">
        <h2 className="text-[1.55rem] font-extrabold leading-tight sm:text-3xl">There is a place for you here.</h2>
        <p className="mt-3 max-w-3xl text-[15px] leading-7 text-[var(--sc-warm-action)] sm:text-base sm:leading-8">Whether you are exploring faith, looking for a church family, or seeking opportunities to serve your community, we would love to connect with you.</p>
        <div className="mt-5 flex flex-col gap-2.5 min-[440px]:flex-row min-[440px]:flex-wrap sm:mt-6 sm:gap-3">
          <Link href={website ? "/visit" : "/connect"} className="inline-flex min-h-11 w-full items-center justify-center rounded-full min-[440px]:w-auto sm:min-h-12 bg-[var(--sc-warm-action)] !text-white px-6 py-3 text-sm font-bold text-[var(--sc-warm-ink)] hover:opacity-90">Plan a visit</Link>
          <Link href={website ? "/ministries" : "/groups"} className="inline-flex min-h-11 w-full items-center justify-center rounded-full min-[440px]:w-auto sm:min-h-12 border border-[var(--sc-warm-border)] px-6 py-3 text-sm font-bold text-[var(--sc-warm-ink)] hover:opacity-80">Explore ministries</Link>
          <Link href="/community" className="inline-flex min-h-11 w-full items-center justify-center rounded-full min-[440px]:w-auto sm:min-h-12 border border-[var(--sc-warm-border)] px-6 py-3 text-sm font-bold text-[var(--sc-warm-ink)] hover:bg-white/10">Connect with our community</Link>
        </div>
      </section>
    </main>
  );
}
