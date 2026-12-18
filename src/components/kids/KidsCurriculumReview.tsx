"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { KidsCurriculumShare } from "@/components/kids/KidsCurriculumShare";
import { curriculumShareRoom, type CurriculumShareRoom } from "@/lib/kids-curriculum-share";
import { Button } from "@/components/ui";
import { Q1_2027_LESSONS, Q1_2027_ROOMS, Q1_2027_TIMINGS } from "@/lib/kids-curriculum-2027-q1";
import {
  buildClassroomResourcePack,
  curriculumQuarterSummary,
  SHANAH_2027_THEME,
} from "@/lib/kids-curriculum-resource-pack";
import { TEENS_CURRICULUM_LABEL } from "@/lib/kids-teen-differentiation";
import type { KidsCurriculumFeedback, KidsCurriculumReviewState } from "@/lib/kids-workspace-types";

const months = [
  { name: "January", theme: "Growing roots of faith", prefix: "2027-01" },
  { name: "February", theme: "Growing in love and character", prefix: "2027-02" },
  { name: "March", theme: "Growing as disciples of Jesus", prefix: "2027-03" },
] as const;
const ROOM_SLUGS = ["nursery", "preschool", "elementary", "youth"] as const;

function dateLabel(date: string) {
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function KidsCurriculumReview({
  initialRoom,
  initialRoomSlug,
  canManage = false,
}: {
  initialRoom?: string;
  initialRoomSlug?: string;
  canManage?: boolean;
}) {
  const [shareRooms, setShareRooms] = useState<CurriculumShareRoom[]>([]);
  const [week, setWeek] = useState(0);
  const [room, setRoom] = useState(() => {
    const slug = curriculumShareRoom(initialRoomSlug);
    return slug ? ROOM_SLUGS.indexOf(slug) : initialRoom === TEENS_CURRICULUM_LABEL ? 3 : Math.max(0, Q1_2027_ROOMS.findIndex((name) => name === initialRoom));
  });
  const [section, setSection] = useState<"plan" | "story" | "prep" | "printables" | "family">("plan");
  const [reviewStates, setReviewStates] = useState<KidsCurriculumReviewState[]>([]);
  const [feedback, setFeedback] = useState<KidsCurriculumFeedback[]>([]);
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackCategory, setFeedbackCategory] = useState<"script" | "media" | "activity" | "printable" | "theology" | "general">("general");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const lesson = Q1_2027_LESSONS[week];
  const plan = lesson.classes[room];
  const resource = buildClassroomResourcePack(week, room);
  const quarter = curriculumQuarterSummary();
  const theme = months.find((month) => lesson.date.startsWith(month.prefix))!;
  const imageSrc = `/kids-curriculum/2027-q1/week-${String(week + 1).padStart(2, "0")}.webp`;
  const weekSlug = `week-${String(week + 1).padStart(2, "0")}`;
  const roomSlug = ROOM_SLUGS[room];
  const roomStatus =
    reviewStates.find((row) => row.weekIndex === week && row.roomIndex === room)?.status ?? "draft";
  const roomFeedback = feedback.filter((item) => item.weekIndex === week && item.roomIndex === room).slice(0, 12);

  async function loadReview() {
    const response = await fetch("/api/kids/ministry?curriculumQuarter=1", { cache: "no-store" });
    const body = await response.json();
    if (!response.ok) return;
    setReviewStates(Array.isArray(body.reviewStates) ? body.reviewStates : []);
    setFeedback(Array.isArray(body.feedback) ? body.feedback : []);
  }

  async function setStatus(status: "draft" | "in_review" | "approved" | "published") {
    const response = await fetch("/api/kids/ministry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set-curriculum-status", week: weekSlug, room: roomSlug, status }),
    });
    const body = await response.json();
    if (!response.ok) {
      setStatusMessage(body.error ?? "Could not update status.");
      return;
    }
    await loadReview();
    setStatusMessage(`Curriculum set to ${status.replaceAll("_", " ")}.`);
  }

  async function saveFeedback() {
    if (!feedbackMessage.trim()) return;
    const response = await fetch("/api/kids/ministry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save-curriculum-feedback",
        week: weekSlug,
        room: roomSlug,
        category: feedbackCategory,
        message: feedbackMessage.trim(),
      }),
    });
    const body = await response.json();
    if (!response.ok) {
      setStatusMessage(body.error ?? "Could not save feedback.");
      return;
    }
    setFeedbackMessage("");
    await loadReview();
    setStatusMessage("Leader feedback saved.");
  }

  useEffect(() => {
    if (!canManage) return;
    void loadReview();
  }, [canManage]);

  useEffect(() => {
    if (canManage) return;
    let cancelled = false;
    void fetch("/api/kids/ministry?curriculumShareAccess=1", { cache: "no-store" }).then(async response => {
      if (!response.ok) return;
      const body = await response.json();
      if (!cancelled && Array.isArray(body.rooms)) setShareRooms(body.rooms.filter((value: unknown) => curriculumShareRoom(value)));
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [canManage]);

  return (
    <div className="kids-curriculum">
      <header className="kids-curriculum-heading">
        <p>Curriculum · January–March 2027</p>
        <h2>Growing in God</h2>
        <span>13 Sundays · 4 classrooms · 52 lesson plans</span>
        <p className="kids-curriculum-review-note">
          Shanah City 2027 theme: <strong>{SHANAH_2027_THEME}</strong>. Full-quarter review for teachers and leaders.
          Plans remain separate from weekly published service lessons.
        </p>
      </header>
      <section className="kids-curriculum-picker" aria-label="Quarter overview">
        <h3>Quarter overview</h3>
        <div className="kids-choice-grid kids-months" role="list">
          {quarter.map((item) => (
            <button
              key={item.date}
              type="button"
              className="kids-choice"
              role="listitem"
              aria-pressed={item.weekIndex === week}
              onClick={() => setWeek(item.weekIndex)}
            >
              {dateLabel(item.date)} · {item.title}
            </button>
          ))}
        </div>
      </section>
      <section className="kids-curriculum-picker" aria-label="Choose a curriculum lesson">
        <h3>Choose a classroom</h3>
        <div className="kids-choice-grid" role="group" aria-label="Classroom">
          {Q1_2027_ROOMS.map((item, index) => (
            <button key={item} className="kids-choice" type="button" aria-pressed={room === index} onClick={() => setRoom(index)}>{index === 3 ? TEENS_CURRICULUM_LABEL : item}</button>
          ))}
        </div>
        {(canManage || shareRooms.includes(roomSlug)) && <KidsCurriculumShare key={roomSlug} room={roomSlug} label={resource.roomLabel} />}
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
            <p>{dateLabel(lesson.date)} · {resource.roomLabel}</p>
            <h3>{lesson.title}</h3>
            <p>{lesson.passage}</p>
          </div>
        </div>
        <div className="kids-choice-grid kids-lesson-sections" role="group" aria-label="Lesson resources">
          {([
            { key: "plan", label: "Teaching plan" },
            { key: "story", label: "Story & video" },
            { key: "prep", label: "Preparation" },
            { key: "printables", label: "Printables" },
            { key: "family", label: "Parent take-home" },
          ] as const).map((item) => (
            <button key={item.key} type="button" className="kids-choice" aria-pressed={section === item.key} onClick={() => setSection(item.key)}>{item.label}</button>
          ))}
        </div>
        {section === "plan" && (
          <section className="kids-lesson-body" aria-label="Teaching plan">
            <p className="kids-muted-copy">{Q1_2027_TIMINGS[room]}</p>
            <div className="kids-memory"><strong>Memory verse: {lesson.verse}</strong><p>{lesson.verseIdea}</p><small>Memory idea; read the verse from your classroom Bible.</small></div>
            <div className="kids-memory">
              <strong>Discipleship outcome</strong>
              <p>{resource.discipleshipOutcome}</p>
            </div>
            <dl className="kids-teaching-details">
              <div><dt>Learning objective</dt><dd>{plan.goal}</dd></div>
              <div><dt>Activity & application</dt><dd>{plan.activity}</dd></div>
              <div><dt>Discussion / check understanding</dt><dd>{plan.question}</dd></div>
              <div><dt>Prayer</dt><dd>{room === 0 ? "Thank You, Jesus. Amen." : lesson.prayer}</dd></div>
            </dl>
            {resource.teenDifferentiation && (
              <section aria-label="Teens age-specific teaching" className="grid gap-3">
                <h4>One classroom · three age-band applications</h4>
                <div className="kids-memory"><strong>Shared core truth</strong><p>{resource.teenDifferentiation.coreTruth}</p></div>
                <p className="kids-muted-copy">{resource.teenDifferentiation.facilitation}</p>
                {resource.teenDifferentiation.applications.map((band) => (
                  <div key={band.ages} className="rounded-xl border p-3">
                    <h4>Ages {band.ages}</h4>
                    <dl className="kids-teaching-details">
                      <div><dt>Discussion</dt><dd>{band.discussion}</dd></div>
                      <div><dt>Activity</dt><dd>{band.activity}</dd></div>
                      <div><dt>Weekly challenge</dt><dd>{band.weeklyChallenge}</dd></div>
                    </dl>
                  </div>
                ))}
              </section>
            )}
            <h4>Detailed teacher script</h4>
            <ol className="kids-story-scenes">
              {resource.teacherScript.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}</strong> ({item.minutes} min): {item.guidance}
                </li>
              ))}
            </ol>
            <h4>Scripture memory exercises</h4>
            <ul className="kids-story-scenes">
              {resource.scriptureMemoryExercises.map((item) => <li key={item}>{item}</li>)}
            </ul>
            {resource.youthFormationFocus ? (
              <>
                <h4>Teen formation focus</h4>
                <ul className="kids-story-scenes">
                  {resource.youthFormationFocus.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </>
            ) : null}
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
            <ul className="kids-story-scenes">
              {resource.media.map((item) => (
                <li key={item.label}>
                  <strong>{item.label}:</strong> {item.recommendedUse}
                </li>
              ))}
            </ul>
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
              {resource.prepChecklist.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <Button variant="secondary" className="min-h-11 w-full" href={lesson.gallery}>Open picture story & printable planner</Button>
          </section>
        )}
        {section === "printables" && (
          <section className="kids-lesson-body" aria-label="Printable worksheets and resources">
            <h4>Printable classroom resources</h4>
            <ul className="kids-story-scenes">
              {resource.printableResources.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}</strong> — {item.description}
                  <div className="mt-2">
                    <Button variant="secondary" className="min-h-11 w-full" href={item.href}>
                      Open printable
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        {section === "family" && (
          <section className="kids-lesson-body" aria-label="Parent take-home resources">
            <h4>{resource.parentTakeHome.title}</h4>
            <p>{resource.parentTakeHome.summary}</p>
            <ul className="kids-story-scenes">
              <li><strong>Prayer prompt:</strong> {resource.parentTakeHome.prayerPrompt}</li>
              <li><strong>Memory practice:</strong> {resource.parentTakeHome.memoryPractice}</li>
              <li><strong>Family action:</strong> {resource.parentTakeHome.familyAction}</li>
            </ul>
            {resource.teenDifferentiation && (
              <ul className="kids-story-scenes">
                {resource.teenDifferentiation.applications.map((band) => <li key={band.ages}><strong>Ages {band.ages}:</strong> {band.takeHome}</li>)}
              </ul>
            )}
            <Button className="min-h-11 w-full" href={resource.parentTakeHome.href}>
              Open parent take-home sheet
            </Button>
          </section>
        )}
      </article>
      {canManage ? (
        <section className="kids-curriculum-picker" aria-label="Leader review workflow">
          <h3>Leader review workflow</h3>
          <p className="kids-muted-copy">Status for {dateLabel(lesson.date)} · {resource.roomLabel}: <strong>{roomStatus.replaceAll("_", " ")}</strong></p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" className="min-h-11 w-full" onClick={() => void setStatus("in_review")}>Mark in review</Button>
            <Button variant="secondary" className="min-h-11 w-full" onClick={() => void setStatus("approved")}>Approve</Button>
            <Button className="min-h-11 w-full" onClick={() => void setStatus("published")}>Publish</Button>
            <Button variant="secondary" className="min-h-11 w-full" onClick={() => void setStatus("draft")}>Reset to draft</Button>
          </div>
          <label className="kids-curriculum-date mt-3">
            <span>Feedback category</span>
            <select value={feedbackCategory} onChange={(event) => setFeedbackCategory(event.target.value as typeof feedbackCategory)}>
              <option value="general">General</option>
              <option value="script">Script</option>
              <option value="media">Media</option>
              <option value="activity">Activity</option>
              <option value="printable">Printable</option>
              <option value="theology">Theology</option>
            </select>
          </label>
          <label className="kids-curriculum-date mt-3">
            <span>Leader feedback note</span>
            <textarea
              value={feedbackMessage}
              onChange={(event) => setFeedbackMessage(event.target.value)}
              rows={3}
              placeholder="Add approval notes, edits, or follow-up requests"
            />
          </label>
          <Button variant="secondary" className="min-h-11 w-full mt-3" onClick={() => void saveFeedback()} disabled={!feedbackMessage.trim()}>
            Save feedback
          </Button>
          {statusMessage ? <p className="kids-muted-copy mt-2">{statusMessage}</p> : null}
          {roomFeedback.length > 0 ? (
            <ul className="kids-story-scenes mt-3">
              {roomFeedback.map((item) => (
                <li key={item.id}>
                  <strong>{item.category}</strong>: {item.message}
                </li>
              ))}
            </ul>
          ) : (
            <p className="kids-muted-copy mt-3">No feedback notes yet for this classroom/week.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
