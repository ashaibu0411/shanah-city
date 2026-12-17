"use client";

import { useState } from "react";
import Image from "next/image";
import { Button, Card } from "@/components/ui";
import { Q1_2027_LESSONS, Q1_2027_ROOMS, Q1_2027_TIMINGS } from "@/lib/kids-curriculum-2027-q1";

const months = [
  { name: "January", theme: "Growing roots of faith", prefix: "2027-01" },
  { name: "February", theme: "Growing in love and character", prefix: "2027-02" },
  { name: "March", theme: "Growing as disciples of Jesus", prefix: "2027-03" },
] as const;

function dateLabel(date: string) {
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function KidsCurriculumReview() {
  const [week, setWeek] = useState(0);
  const [room, setRoom] = useState(0);
  const lesson = Q1_2027_LESSONS[week];
  const plan = lesson.classes[room];
  const theme = months.find((month) => lesson.date.startsWith(month.prefix));
  const selectStyle = "mt-1 block min-h-12 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-soft)] p-3 text-base text-[var(--color-ink)]";
  return (
    <Card className="space-y-5 text-[var(--color-ink)]">
      <div>
        <p className="text-sm font-semibold text-[var(--color-ink-muted)]">January–March 2027</p>
        <h2 className="mt-1 font-display text-2xl font-semibold">Growing in God</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">Expansion begins with growing in Christ. Review 13 weekly themes and 52 age-specific plans before the year begins. Proposed curriculum for teacher and leader review; it does not publish or replace saved weekly lessons.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">Sunday lesson
          <select className={selectStyle} value={week} onChange={(e) => setWeek(Number(e.target.value))}>
            {months.map((month) => (
              <optgroup key={month.name} label={month.name + " — " + month.theme}>
                {Q1_2027_LESSONS.map((item, index) => item.date.startsWith(month.prefix) ? <option key={item.date} value={index}>{dateLabel(item.date)} — {item.title}</option> : null)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">Classroom
          <select className={selectStyle} value={room} onChange={(e) => setRoom(Number(e.target.value))}>
            {Q1_2027_ROOMS.map((item, index) => <option key={item} value={index}>{item}</option>)}
          </select>
        </label>
      </div>
      <section aria-live="polite" className="border-t border-[var(--color-border)] pt-4">
        <p className="text-sm font-semibold text-[var(--color-ink-muted)]">{theme?.theme} — {dateLabel(lesson.date)}</p>
        <h3 className="mt-1 font-display text-xl font-semibold">{lesson.title}</h3>
        <p className="mt-1 text-sm">{lesson.passage}</p>
        <div className="mt-3 rounded-xl bg-[var(--color-bg-soft)] p-4">
          <p className="text-sm font-semibold">Memory verse: {lesson.verse}</p>
          <p className="mt-1 text-sm">{lesson.verseIdea} <span className="text-[var(--color-ink-muted)]">(memory idea; read the verse from your classroom Bible)</span></p>
        </div>
        <h4 className="mt-5 text-lg font-semibold">Bible picture story</h4>
        <figure className="mt-3 overflow-hidden rounded-xl border border-[var(--color-border)]">
          <Image src={`/kids-curriculum/2027-q1/week-${String(week+1).padStart(2,"0")}.webp`} width={358} height={268} unoptimized alt={lesson.imageAlt} className="h-auto w-full object-contain sm:max-w-lg sm:mx-auto" />
          <figcaption className="p-3 text-sm text-[var(--color-ink-muted)]">Storybook illustration for {lesson.title}. Open the illustrated story below for the full sequence.</figcaption>
        </figure>
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
          {lesson.scenes.map((scene) => <li key={scene}>{scene}</li>)}
        </ol>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Button variant="secondary" className="min-h-12 w-full" href={lesson.gallery}>View illustrated story</Button>
          <Button variant="secondary" className="min-h-12 w-full" href={lesson.video}>Watch Bible story video</Button>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[var(--color-ink-muted)]">Picture slideshow and printable planner: FreeBibleimages (see each gallery for credits and terms). Video: {lesson.videoSource}; link begins at the matching story. Stop at the end of that story. Teachers must preview external content for age suitability and ads; use the picture story offline if needed. {room === 0 ? "Nursery: use pictures with an adult; video is optional teacher preparation, not required screen time." : room === 3 ? "Youth: use the video as an optional opener, then read and discuss the full passage." : ""}</p>
        <h4 className="mt-5 text-lg font-semibold">{Q1_2027_ROOMS[room]} teaching plan</h4>
        <p className="mt-2 text-sm text-[var(--color-ink-muted)]">{Q1_2027_TIMINGS[room]}</p>
        <dl className="mt-3 space-y-3 text-sm leading-relaxed">
          <div><dt className="font-semibold">Learning objective</dt><dd>{plan.goal}</dd></div>
          <div><dt className="font-semibold">Activity & application</dt><dd>{plan.activity}</dd></div>
          <div><dt className="font-semibold">Discussion / check understanding</dt><dd>{plan.question}</dd></div>
          <div><dt className="font-semibold">Materials to prepare</dt><dd>{plan.materials}</dd></div>
          <div><dt className="font-semibold">Prayer</dt><dd>{room === 0 ? "Thank You, Jesus. Amen." : lesson.prayer}</dd></div>
        </dl>
        <p className="mt-4 rounded-xl border border-[var(--color-border)] p-3 text-sm text-[var(--color-ink-muted)]">Teacher review: read the passage, preview the media, prepare supplies and adapt for accessibility. For young children use large, non-choking, washable materials and no required physical contact. Never require a child to disclose personal experiences. Friday teachers may reinforce the same theme without requiring a repeat of Sunday's lesson.</p>
        <div className="mt-4 flex justify-between gap-2">
          <Button variant="secondary" className="min-h-11" disabled={week === 0} onClick={() => setWeek((n) => Math.max(0,n-1))}>Previous week</Button>
          <Button variant="secondary" className="min-h-11" disabled={week === Q1_2027_LESSONS.length-1} onClick={() => setWeek((n) => Math.min(Q1_2027_LESSONS.length-1,n+1))}>Next week</Button>
        </div>
      </section>
    </Card>
  );
}
