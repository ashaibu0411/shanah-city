"use client";

import { useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui";
import { Q1_2027_LESSONS, Q1_2027_ROOMS, Q1_2027_TIMINGS } from "@/lib/kids-curriculum-2027-q1";

const months = [
  { name: "January", theme: "Growing roots of faith", prefix: "2027-01" },
  { name: "February", theme: "Growing in love and character", prefix: "2027-02" },
  { name: "March", theme: "Growing as disciples of Jesus", prefix: "2027-03" },
] as const;

function dateLabel(date: string) {
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function KidsCurriculumReview({ initialRoom }: { initialRoom?: string }) {
  const [week, setWeek] = useState(0);
  const [room, setRoom] = useState(() => Math.max(0, Q1_2027_ROOMS.findIndex((name) => name === initialRoom)));
  const [section, setSection] = useState<"plan" | "story" | "prep">("plan");
  const lesson = Q1_2027_LESSONS[week];
  const plan = lesson.classes[room];
  const theme = months.find((month) => lesson.date.startsWith(month.prefix))!;
  const imageSrc = `/kids-curriculum/2027-q1/week-${String(week + 1).padStart(2, "0")}.webp`;

  return (
    <div className="kids-curriculum">
      <header className="kids-curriculum-heading">
        <p>Curriculum · January–March 2027</p>
        <h2>Growing in God</h2>
        <span>13 Sundays · 4 classrooms · 52 lesson plans</span>
        <p className="kids-curriculum-review-note">For teacher and leader review. These plans are separate from published weekly service lessons.</p>
      </header>
      <section className="kids-curriculum-picker" aria-label="Choose a curriculum lesson">
        <h3>Choose a classroom</h3>
        <div className="kids-choice-grid" role="group" aria-label="Classroom">
          {Q1_2027_ROOMS.map((item, index) => (
            <button key={item} className="kids-choice" type="button" aria-pressed={room === index} onClick={() => setRoom(index)}>{item}</button>
          ))}
        </div>
        <h3>Choose a Sunday</h3>
        <div className="kids-choice-grid kids-months" role="group" aria-label="Month">
          {months.map((month) => (
            <button key={month.prefix} className="kids-choice" type="button" aria-pressed={theme.prefix === month.prefix} onClick={() => setWeek(Q1_2027_LESSONS.findIndex((item) => item.date.startsWith(month.prefix)))}>{month.name}</button>
          ))}
        </div>
        <p className="kids-muted-copy">{theme.theme}</p>
        <label className="kids-curriculum-date">
          <span className="sr-only">Sunday lesson</span>
          <select value={week} onChange={(e) => setWeek(Number(e.target.value))}>
            {Q1_2027_LESSONS.map((item, index) => item.date.startsWith(theme.prefix) ? <option key={item.date} value={index}>{dateLabel(item.date)} — {item.title}</option> : null)}
          </select>
        </label>
        <div className="kids-week-controls">
          <button type="button" className="kids-choice" disabled={week === 0} onClick={() => setWeek((n) => Math.max(0, n - 1))}>← Previous</button>
          <span>Week {week + 1} of {Q1_2027_LESSONS.length}</span>
          <button type="button" className="kids-choice" disabled={week === Q1_2027_LESSONS.length - 1} onClick={() => setWeek((n) => Math.min(Q1_2027_LESSONS.length - 1, n + 1))}>Next →</button>
        </div>
      </section>
      <article className="kids-curriculum-lesson">
        <div className="kids-lesson-banner" aria-live="polite">
          <Image src={imageSrc} width={100} height={76} unoptimized alt="" />
          <div>
            <p>{dateLabel(lesson.date)} · {Q1_2027_ROOMS[room]}</p>
            <h3>{lesson.title}</h3>
            <p>{lesson.passage}</p>
          </div>
        </div>
        <div className="kids-choice-grid kids-lesson-sections" role="group" aria-label="Lesson resources">
          {([{ key: "plan", label: "Teaching plan" }, { key: "story", label: "Story & video" }, { key: "prep", label: "Preparation" }] as const).map((item) => (
            <button key={item.key} type="button" className="kids-choice" aria-pressed={section === item.key} onClick={() => setSection(item.key)}>{item.label}</button>
          ))}
        </div>
        {section === "plan" && (
          <section className="kids-lesson-body" aria-label="Teaching plan">
            <p className="kids-muted-copy">{Q1_2027_TIMINGS[room]}</p>
            <div className="kids-memory"><strong>Memory verse: {lesson.verse}</strong><p>{lesson.verseIdea}</p><small>Memory idea; read the verse from your classroom Bible.</small></div>
            <dl className="kids-teaching-details">
              <div><dt>Learning objective</dt><dd>{plan.goal}</dd></div>
              <div><dt>Activity & application</dt><dd>{plan.activity}</dd></div>
              <div><dt>Discussion / check understanding</dt><dd>{plan.question}</dd></div>
              <div><dt>Prayer</dt><dd>{room === 0 ? "Thank You, Jesus. Amen." : lesson.prayer}</dd></div>
            </dl>
            <Button variant="secondary" className="min-h-11 w-full" onClick={() => setSection("story")}>Open illustrated story & video</Button>
          </section>
        )}
        {section === "story" && (
          <section className="kids-lesson-body" aria-label="Bible picture story and video">
            <figure className="kids-story-figure">
              <Image src={imageSrc} width={358} height={268} unoptimized alt={lesson.imageAlt} />
              <figcaption>Storybook illustration for {lesson.title}.</figcaption>
            </figure>
            <ol className="kids-story-scenes">{lesson.scenes.map((scene) => <li key={scene}>{scene}</li>)}</ol>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button variant="secondary" className="min-h-12 w-full" href={lesson.gallery}>View illustrated story</Button>
              <Button className="min-h-12 w-full" href={lesson.video}>Watch Bible story video</Button>
            </div>
            <p className="kids-muted-copy">Picture slideshow and printable planner: FreeBibleimages (see gallery for credits and terms). Video: {lesson.videoSource}; link begins at the matching story. Stop at its end. Preview external content for age suitability and ads. {room === 0 ? "Nursery: use pictures with an adult; video is optional teacher preparation." : room === 3 ? "Youth: use the video as an optional opener, then read and discuss the full passage." : ""}</p>
          </section>
        )}
        {section === "prep" && (
          <section className="kids-lesson-body" aria-label="Teacher preparation">
            <h4>Materials to prepare</h4><p>{plan.materials}</p>
            <h4>Before class</h4>
            <ul className="kids-story-scenes">
              <li>Read {lesson.passage} in your Bible.</li>
              <li>Preview the illustrated story and video for your classroom.</li>
              <li>Prepare the supplies, adjust the activity for accessibility, and use large washable non-choking materials with young children.</li>
              <li>Never require physical contact or personal disclosures. Friday teachers may reinforce Sunday's theme without repeating the lesson.</li>
            </ul>
            <Button variant="secondary" className="min-h-11 w-full" href={lesson.gallery}>Open picture story & printable planner</Button>
          </section>
        )}
      </article>
    </div>
  );
}
