"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { KidsCurriculumShare } from "@/components/kids/KidsCurriculumShare";
import { curriculumShareRoom, type CurriculumShareRoom } from "@/lib/kids-curriculum-share";
import { Button } from "@/components/ui";
import { Q1_2027_LESSONS, Q1_2027_ROOMS } from "@/lib/kids-curriculum-2027-q1";
import {
  buildClassroomResourcePack,
  curriculumClassroomSummary,
  curriculumInitialClassroomWeek,
  Q1_2027_FAMILY_SERVICE_DATE,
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
  initialWeekSlug,
  initialSection,
  canManage = false,
}: {
  initialRoom?: string;
  initialRoomSlug?: string;
  initialWeekSlug?: string;
  initialSection?: string;
  canManage?: boolean;
}) {
  const [shareRooms, setShareRooms] = useState<CurriculumShareRoom[]>([]);
  const [week, setWeek] = useState(() => curriculumInitialClassroomWeek(initialWeekSlug));
  const [room, setRoom] = useState(() => {
    const slug = curriculumShareRoom(initialRoomSlug);
    return slug ? ROOM_SLUGS.indexOf(slug) : initialRoom === TEENS_CURRICULUM_LABEL ? 3 : Math.max(0, Q1_2027_ROOMS.findIndex((name) => name === initialRoom));
  });
  const [section, setSection] = useState<"plan" | "story" | "prep" | "printables" | "family">(initialSection === "printables" || initialSection === "story" || initialSection === "prep" || initialSection === "family" ? initialSection : "plan");
  const [reviewStates, setReviewStates] = useState<KidsCurriculumReviewState[]>([]);
  const [feedback, setFeedback] = useState<KidsCurriculumFeedback[]>([]);
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackCategory, setFeedbackCategory] = useState<"script" | "media" | "activity" | "printable" | "theology" | "general">("general");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const lesson = Q1_2027_LESSONS[week];
  const resource = buildClassroomResourcePack(week, room);
  const quarter = curriculumClassroomSummary(room);
  const classPosition = quarter.findIndex(item => item.weekIndex === week);
  const isTeen = room === 3;
  const theme = months.find((month) => lesson.date.startsWith(month.prefix))!;
  const imageSrc = `/kids-curriculum/2027-q1/week-${String(week + 1).padStart(2, "0")}.webp`;
  const weekSlug = `week-${String(week + 1).padStart(2, "0")}`;
  const roomSlug = ROOM_SLUGS[room];
  const roomStatus =
    reviewStates.find((row) => row.weekIndex === week && row.roomIndex === room)?.status ?? "draft";
  const roomFeedback = feedback.filter((item) => item.weekIndex === week && item.roomIndex === room).slice(0, 12);

  useEffect(() => { setFeedbackMessage(""); setStatusMessage(null); }, [week, room]);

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
        <h2>{isTeen ? "Rooted in Christ" : "Growing in God"}</h2>
        <span>{isTeen ? "Shanah Teens" : "Shanah Kids"} · {quarter.length} classroom Sundays · {isTeen ? "Ages 12–19" : "3 classrooms"}</span>
        <p className="kids-curriculum-review-note"><strong>{dateLabel(Q1_2027_FAMILY_SERVICE_DATE)} — Family service (joint worship). No separate Kids or Teens classes.</strong> Classes begin {dateLabel(quarter[0].date)}.</p>
        <p className="kids-curriculum-review-note">Revised Q1 materials · Review with your ministry leader before classroom use.</p>
      </header>
      <section className="kids-curriculum-picker" aria-label="Choose a curriculum lesson">
        <div className="kids-choice-grid kids-track-selector" role="group" aria-label="Curriculum track">
          <button className="kids-choice" type="button" aria-pressed={!isTeen} onClick={() => setRoom((current) => current === 3 ? 0 : current)}>Shanah Kids</button>
          <button className="kids-choice" type="button" aria-pressed={isTeen} onClick={() => setRoom(3)}>{TEENS_CURRICULUM_LABEL}</button>
        </div>
        {!isTeen && (
          <div className="kids-choice-grid kids-classroom-selector" role="group" aria-label="Classroom">
            {Q1_2027_ROOMS.slice(0, 3).map((item, index) => (
              <button key={item} className="kids-choice" type="button" aria-pressed={room === index} onClick={() => setRoom(index)}>{item}</button>
            ))}
          </div>
        )}
        <p className="kids-muted-copy">{isTeen ? "One 45-minute Bible study for everyone aged 12–19." : "Choose your classroom for age-appropriate activities."}</p>
        {(canManage || shareRooms.includes(roomSlug)) && <KidsCurriculumShare key={roomSlug} room={roomSlug} label={resource.roomLabel} />}
        <h3>Choose a Sunday</h3>
        <div className="kids-choice-grid kids-months" role="group" aria-label="Month">
          {months.map((month) => (
            <button key={month.prefix} className="kids-choice" type="button" aria-pressed={theme.prefix === month.prefix} onClick={() => setWeek(quarter.find(item => item.date.startsWith(month.prefix))?.weekIndex ?? quarter[0].weekIndex)}>{month.name}</button>
          ))}
        </div>
        <p className="kids-muted-copy">{theme.theme}</p>
        <label className="kids-curriculum-date">
          <span className="sr-only">Sunday lesson</span>
          <select value={week} onChange={(e) => setWeek(Number(e.target.value))}>
            {quarter.filter(item => item.date.startsWith(theme.prefix)).map(item => <option key={item.date} value={item.weekIndex}>{dateLabel(item.date)} — {item.title}</option>)}
          </select>
        </label>
        <div className="kids-week-controls">
          <button type="button" className="kids-choice" disabled={classPosition === 0} onClick={() => setWeek(quarter[Math.max(0, classPosition - 1)].weekIndex)}>← Previous</button>
          <span>Lesson {classPosition + 1} of {quarter.length}</span>
          <button type="button" className="kids-choice" disabled={classPosition === quarter.length - 1} onClick={() => setWeek(quarter[Math.min(quarter.length - 1, classPosition + 1)].weekIndex)}>Next →</button>
        </div>
        <details className="kids-quarter-overview">
          <summary>View full Q1 schedule</summary>
          <ol className="kids-quarter-list">
            <li className="kids-memory"><strong>{dateLabel(Q1_2027_FAMILY_SERVICE_DATE)} · Family service</strong><p className="kids-muted-copy">Joint worship with families; no separate classes.</p></li>
            {quarter.map(item => <li key={item.date}><button className="kids-choice" type="button" aria-pressed={week === item.weekIndex} onClick={() => setWeek(item.weekIndex)}>{dateLabel(item.date)} · {item.title}</button></li>)}
          </ol>
        </details>
      </section>
      <article className="kids-curriculum-lesson">
        <div className="kids-lesson-banner" aria-live="polite">
          {!isTeen && <Image src={imageSrc} width={100} height={76} unoptimized alt="" />}
          <div>
            <p>{dateLabel(lesson.date)} · {resource.roomLabel}</p>
            <h3>{resource.title}</h3>
            <p>{resource.passage}</p>
          </div>
        </div>
        <div className="kids-choice-grid kids-lesson-sections" role="group" aria-label="Lesson resources">
          {([
            { key: "plan", label: "Teaching plan" },
            { key: "story", label: isTeen ? "Study & video" : "Story & video" },
            { key: "prep", label: "Preparation" },
            { key: "printables", label: "Printables" },
            { key: "family", label: isTeen ? "Family discussion" : "Parent take-home" },
          ] as const).map((item) => (
            <button key={item.key} type="button" className="kids-choice" aria-pressed={section === item.key} onClick={() => setSection(item.key)}>{item.label}</button>
          ))}
        </div>
        {section === "plan" && (
          <section className="kids-lesson-body" aria-label="Teaching plan">
            <p className="kids-muted-copy">{resource.timingGuide}</p>
            <div className="kids-memory"><strong>Memory verse: {resource.verse}</strong><p>{resource.verseIdea}</p><small>Memory idea; read the verse from your classroom Bible.</small></div>
            <div className="kids-memory">
              <strong>Discipleship outcome</strong>
              <p>{resource.discipleshipOutcome}</p>
            </div>
            <dl className="kids-teaching-details">
              <div><dt>Learning objective</dt><dd>{resource.teacherAim}</dd></div>
              <div><dt>Activity & application</dt><dd>{resource.teenStudy?.activity ?? resource.activityPlan[0]}</dd></div>
              <div><dt>Discussion / check understanding</dt><dd>{resource.question}</dd></div>
              <div><dt>Prayer</dt><dd>{resource.prayer}</dd></div>
            </dl>
            {resource.teenStudy && (
              <section aria-label="Unified Teens Bible study" className="kids-memory">
                <h4>One lesson · Ages 12–19</h4>
                <p><strong>Case discussion:</strong> {resource.teenStudy.caseStudy}</p>
                <p><strong>Weekly challenge:</strong> {resource.teenStudy.weeklyChallenge}</p>
                <p className="kids-muted-copy">Keep discussion supervised and voluntary. Do not require private disclosures; older learners are not supervisors. Follow ministry safeguarding procedures.</p>
              </section>
            )}
            <details className="kids-resource-details" open={isTeen}>
            <summary>Detailed teacher script</summary>
            <ol className="kids-story-scenes">
              {resource.teacherScript.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}</strong> ({item.minutes} min): {item.guidance}
                </li>
              ))}
            </ol>
            </details>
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
            <Button variant="secondary" className="min-h-11 w-full" onClick={() => setSection("story")}>{isTeen ? "Open Bible study & video" : "Open illustrated story & video"}</Button>
          </section>
        )}
        {section === "story" && (
          <section className="kids-lesson-body" aria-label={isTeen ? "Teens Bible study and video" : "Bible picture story and video"}>
            {resource.teenStudy ? (
              <>
                <div className="kids-memory"><strong>Read {resource.passage}</strong><p>{resource.teenStudy.context}</p></div>
                <h4>Explore the passage</h4>
                <p>{resource.teenStudy.story}</p>
                <h4>Group discussion</h4>
                <p>{resource.teenStudy.question}</p>
                {resource.media.map(item => <div className="kids-memory" key={item.url}>
                  <h4>{item.label}</h4>
                  <p className="kids-muted-copy">{item.source} · {item.recommendedUse}</p>
                  <Button className="min-h-12 w-full mt-2" href={item.url}>Watch Teens study video</Button>
                </div>)}
              </>
            ) : (
              <>
                <figure className="kids-story-figure">
                  <Image src={imageSrc} width={358} height={268} unoptimized alt={lesson.imageAlt} />
                  <figcaption>Storybook illustration for {lesson.title}.</figcaption>
                </figure>
                <ol className="kids-story-scenes">{lesson.scenes.map(scene => <li key={scene}>{scene}</li>)}</ol>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button variant="secondary" className="min-h-12 w-full" href={lesson.gallery}>View illustrated story</Button>
                  <Button className="min-h-12 w-full" href={lesson.video}>Watch Bible story video</Button>
                </div>
                <p className="kids-muted-copy">Illustrations: FreeBibleimages (see gallery for credits and terms). Video: {lesson.videoSource}. Preview the selected segment for age suitability and ads. {room === 0 ? "Nursery: use pictures with an adult; video is optional teacher preparation." : ""}</p>
              </>
            )}
          </section>
        )}
        {section === "prep" && (
          <section className="kids-lesson-body" aria-label="Teacher preparation">
            <h4>Materials to prepare</h4><p>{resource.materials}</p>
            <h4>Before class</h4>
            <ul className="kids-story-scenes">
              {resource.prepChecklist.map((item) => <li key={item}>{item}</li>)}
            </ul>
            {!isTeen && <Button variant="secondary" className="min-h-11 w-full" href={lesson.gallery}>Open picture story & printable planner</Button>}
          </section>
        )}
        {section === "printables" && (
          <section className="kids-lesson-body" aria-label="Printable worksheets and resources">
            <h4>{isTeen ? "Teens study sheets" : "Ready-to-print classroom resources"}</h4>
            {resource.coloring && (
              <div className="kids-coloring-card">
                <Image src={resource.coloring.preview} width={612} height={792} unoptimized alt={resource.title + " black-and-white coloring page preview"} />
                <div>
                  <h4>Bible story coloring page</h4>
                  <p>One page · US Letter · Black and white</p>
                  <p className="kids-muted-copy">{room === 0 ? "Adult-guided coloring." : "Color the Bible story and talk through the key truth."}</p>
                  <Button className="min-h-11 w-full mt-2" href={resource.coloring.href}>Preview & print coloring page</Button>
                  <a className="kids-secondary-link kids-download-link" href={resource.coloring.download}>Download coloring PDF</a>
                </div>
              </div>
            )}
            <div className="kids-printable-grid">
              {resource.printableResources.filter(item => item.href !== resource.coloring?.href).map(item => (
                <div className="kids-printable-card" key={item.title}>
                  <h4>{item.title}</h4>
                  <p>{item.description}</p>
                  <Button variant="secondary" className="min-h-11 w-full mt-2" href={item.href}>Open printable</Button>
                </div>
              ))}
            </div>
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
            <Button className="min-h-11 w-full" href={resource.parentTakeHome.href}>
              {isTeen ? "Open family discussion sheet" : "Open parent take-home sheet"}
            </Button>
          </section>
        )}
      </article>
      {canManage ? (
        <section className="kids-curriculum-picker" aria-label="Leader review workflow">
          <h3>Leader review workflow</h3>
          <p className="kids-muted-copy">Q1 resources updated for 2027. Review the revised materials before classroom use; prior review records are unchanged.</p>
          <p className="kids-muted-copy">Recorded review status for {dateLabel(lesson.date)} · {resource.roomLabel}: <strong>{roomStatus.replaceAll("_", " ")}</strong></p>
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
