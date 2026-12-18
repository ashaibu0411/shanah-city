import { Q1_2027_LESSONS, Q1_2027_ROOMS, Q1_2027_TIMINGS } from "@/lib/kids-curriculum-2027-q1";

import { buildTeenDifferentiation, TEENS_CURRICULUM_LABEL, type TeenDifferentiation } from "@/lib/kids-teen-differentiation";

export const SHANAH_2027_THEME = "Expansion";

export type CurriculumWorkflowStatus = "draft" | "in_review" | "approved" | "published";

export type CurriculumScriptSegment = {
  title: string;
  minutes: number;
  guidance: string;
};

export type CurriculumMediaGuide = {
  label: string;
  url: string;
  source: string;
  recommendedUse: string;
};

export type CurriculumPrintResource = {
  title: string;
  description: string;
  href: string;
};

export type CurriculumTakeHomeResource = {
  title: string;
  summary: string;
  prayerPrompt: string;
  memoryPractice: string;
  familyAction: string;
  href: string;
};

export type ClassroomResourcePack = {
  weekIndex: number;
  roomIndex: number;
  roomLabel: string;
  date: string;
  title: string;
  passage: string;
  verse: string;
  verseIdea: string;
  weeklyTheme: string;
  ministryTheme: string;
  timingGuide: string;
  teacherAim: string;
  discipleshipOutcome: string;
  openingScript: string;
  storySummary: string;
  media: CurriculumMediaGuide[];
  teacherScript: CurriculumScriptSegment[];
  prepChecklist: string[];
  activityPlan: string[];
  scriptureMemoryExercises: string[];
  printableResources: CurriculumPrintResource[];
  parentTakeHome: CurriculumTakeHomeResource;
  youthFormationFocus?: string[];
  teenDifferentiation?: TeenDifferentiation;
};

export type CurriculumWeekSummary = {
  weekIndex: number;
  date: string;
  title: string;
  passage: string;
  verse: string;
  theme: string;
};

const ROOM_SLUGS = ["nursery", "preschool", "elementary", "youth"] as const;

function slugWeek(weekIndex: number) {
  return `week-${String(weekIndex + 1).padStart(2, "0")}`;
}

function weekTheme(weekIndex: number) {
  const month = weekIndex <= 4 ? "roots" : weekIndex <= 8 ? "character" : "discipleship";
  if (month === "roots") return "Growing roots of faith";
  if (month === "character") return "Growing in love and character";
  return "Growing as disciples of Jesus";
}

function baseDiscipleshipOutcome(roomIndex: number) {
  if (roomIndex === 0) return "Children experience God's love through secure care and joyful worship rhythms.";
  if (roomIndex === 1) return "Children practice simple obedience, prayer, and memory habits with adult support.";
  if (roomIndex === 2) return "Children connect Scripture truth to daily discipleship choices at school and home.";
  return "Youth deepen identity in Christ, spiritual maturity, purpose, apologetics confidence, and practical Christian living.";
}

function youthFormationFocus(lessonTitle: string) {
  return [
    `Identity in Christ through ${lessonTitle}`,
    "Discipleship habits: prayer, Scripture, accountability, service",
    "Apologetics lens: explain and defend biblical hope respectfully",
    "Purpose and calling: connect faith to real-life decisions",
    "Practical Christian living in school, relationships, and digital spaces",
  ];
}

function printableBaseHref(weekIndex: number, roomIndex: number) {
  return `/kids-ministry/curriculum/print/${slugWeek(weekIndex)}/${ROOM_SLUGS[roomIndex]}`;
}

function parentBaseHref(weekIndex: number, roomIndex: number) {
  return `/kids-ministry/curriculum/parent/${slugWeek(weekIndex)}/${ROOM_SLUGS[roomIndex]}`;
}

export function curriculumQuarterSummary(): CurriculumWeekSummary[] {
  return Q1_2027_LESSONS.map((lesson, weekIndex) => ({
    weekIndex,
    date: lesson.date,
    title: lesson.title,
    passage: lesson.passage,
    verse: lesson.verse,
    theme: weekTheme(weekIndex),
  }));
}

export function curriculumWeekBySlug(weekSlug: string) {
  const match = /^week-(\d{2})$/i.exec(weekSlug.trim());
  if (!match) return null;
  const weekIndex = Number(match[1]) - 1;
  if (!Number.isInteger(weekIndex) || weekIndex < 0 || weekIndex >= Q1_2027_LESSONS.length) return null;
  return { weekIndex, lesson: Q1_2027_LESSONS[weekIndex] };
}

export function curriculumRoomIndexBySlug(roomSlug: string) {
  const index = ROOM_SLUGS.indexOf(roomSlug.trim().toLowerCase() as (typeof ROOM_SLUGS)[number]);
  return index >= 0 ? index : null;
}

export function buildClassroomResourcePack(weekIndex: number, roomIndex: number): ClassroomResourcePack {
  const lesson = Q1_2027_LESSONS[weekIndex];
  if (!lesson) throw new Error("Unknown curriculum week");
  if (!Q1_2027_ROOMS[roomIndex]) throw new Error("Unknown curriculum room");
  const classPlan = lesson.classes[roomIndex];
  const roomLabel = roomIndex === 3 ? TEENS_CURRICULUM_LABEL : Q1_2027_ROOMS[roomIndex];
  const teenDifferentiation = roomIndex === 3 ? buildTeenDifferentiation(lesson.date) : undefined;
  const printableHref = printableBaseHref(weekIndex, roomIndex);
  const takeHomeHref = parentBaseHref(weekIndex, roomIndex);
  const scripturePrompt =
    roomIndex <= 1
      ? `Repeat ${lesson.verse} together with gestures and one short phrase at a time.`
      : `Read ${lesson.verse} in context and explain how it supports the main theme of ${SHANAH_2027_THEME}.`;

  const script: CurriculumScriptSegment[] = [
    {
      title: "Welcome and pastoral care",
      minutes: roomIndex === 0 ? 2 : 5,
      guidance: `Warmly greet each child by name, check emotional state, and connect today's lesson (${lesson.title}) to Shanah City's ${SHANAH_2027_THEME} theme of ${weekTheme(weekIndex).toLowerCase()}.`,
    },
    {
      title: "Scripture and story teaching",
      minutes: roomIndex === 0 ? 3 : roomIndex === 1 ? 7 : 12,
      guidance: `Teach ${lesson.passage} using clear age-level language. Core emphasis: ${classPlan.goal}.`,
    },
    {
      title: "Guided response activity",
      minutes: roomIndex === 0 ? 3 : roomIndex === 1 ? 9 : 14,
      guidance: `Lead: ${classPlan.activity}. Reinforce safety, participation, and gospel clarity for every learner.`,
    },
    {
      title: "Memory and discipleship application",
      minutes: roomIndex === 0 ? 1 : roomIndex === 1 ? 4 : 8,
      guidance: `Use the memory exercise to move from information to formation. Prompt: ${classPlan.question}`,
    },
    {
      title: "Prayer and family commissioning",
      minutes: roomIndex === 0 ? 1 : 4,
      guidance: `Close with prayer (${lesson.prayer}) and prepare children for home discussion through the take-home sheet.`,
    },
  ];

  if (teenDifferentiation) {
    const minutes = [5, 10, 15, 10, 5];
    script.forEach((segment, index) => { segment.minutes = minutes[index]; });
    script[0].guidance += " Invite questions without requiring anyone to reveal personal experiences.";
    script[1].guidance += " Shared core truth: " + teenDifferentiation.coreTruth;
    script[2].guidance += " Use the three age-band discussions and activities below, in parallel within the same supervised classroom.";
    script[3].guidance += " Let each participant choose their age-band weekly challenge and write it privately.";
    script[4].guidance += " Invite voluntary reflection; close together without assigning older participants supervisory roles.";
  }

  const prepChecklist = [
    `Read ${lesson.passage} slowly and note the discipleship objective for ${roomLabel}.`,
    `Preview the story media and verify age appropriateness before class start.`,
    `Prepare materials: ${classPlan.materials}.`,
    "Set up the classroom for inclusion: visual cues, movement space, and sensory support.",
    `Prepare memory activity focused on ${lesson.verse}.`,
    "Pray for each child by name and for family discipleship follow-up.",
    ...(teenDifferentiation ? ["Prepare the three age-band prompts and review supervision arrangements; teaching bands do not authorize adult participation or volunteer access."] : []),
  ];

  const activities = [
    classPlan.activity,
    roomIndex <= 1
      ? "Use a guided drawing/trace page tied to the Bible story scene."
      : "Run a discussion + scenario worksheet for practical Christian living choices.",
    roomIndex === 3
      ? "Youth apologetics mini-lab: answer one worldview question with Scripture and respectful dialogue."
      : "Pair-share one action step to practice this week at home or school.",
  ];

  const memoryExercises = [
    scripturePrompt,
    roomIndex <= 1
      ? "Call-and-response: teacher says half a phrase, class repeats."
      : "Context check: identify who is speaking, to whom, and why the verse matters.",
    roomIndex === 3
      ? "Identity reflection: write how this verse shapes identity, purpose, and witness this week."
      : "Family repeat: practice verse with a parent/guardian before bedtime.",
  ];

  const media: CurriculumMediaGuide[] = [
    {
      label: "Graphical Bible story gallery",
      url: lesson.gallery,
      source: "FreeBibleimages",
      recommendedUse:
        roomIndex === 0
          ? "Teacher-led visual story prompts during circle time."
          : "Project 3-5 scenes and narrate with guided questions.",
    },
    {
      label: "Age-appropriate Bible video",
      url: lesson.video,
      source: lesson.videoSource,
      recommendedUse:
        roomIndex === 3
          ? "Optional short story refresher; preview first. Ages 12–14: retell the main idea; ages 15–17: compare the clip with the passage; ages 18–19: examine its interpretation and discuss a respectful objection. Use the full passage as the primary teaching resource."
          : "Play selected segment and pause to connect with memory verse and response activity.",
    },
  ];

  const printableResources: CurriculumPrintResource[] = [
    {
      title: "Teacher script + class flow",
      description: "Step-by-step teaching script with time blocks, prompts, and transitions.",
      href: `${printableHref}?resource=script`,
    },
    {
      title: "Student worksheet",
      description: "Classroom worksheet tailored to age-level comprehension and discipleship outcome.",
      href: `${printableHref}?resource=worksheet`,
    },
    {
      title: "Memory verse practice card",
      description: "Scripture memory drill sheet with repetition and reflection prompts.",
      href: `${printableHref}?resource=memory`,
    },
    {
      title: "Activity instructions",
      description: "Printable activity directions and supply checklist for volunteers.",
      href: `${printableHref}?resource=activity`,
    },
  ];

  const parentTakeHome: CurriculumTakeHomeResource = {
    title: `${lesson.title} — Family Discipleship Guide`,
    summary: `This week in Shanah Kids (${roomLabel}), we studied ${lesson.passage} and explored "${lesson.verseIdea}".`,
    prayerPrompt: lesson.prayer,
    memoryPractice: `Practice ${lesson.verse} as a family and ask each child to explain what it means in their own words.`,
    familyAction:
      roomIndex === 3
        ? "Discuss one real-life decision this week where following Jesus requires courage, wisdom, and public witness."
        : "Choose one simple action this week that shows faith through love at home, school, or church.",
    href: takeHomeHref,
  };

  return {
    weekIndex,
    roomIndex,
    roomLabel,
    date: lesson.date,
    title: lesson.title,
    passage: lesson.passage,
    verse: lesson.verse,
    verseIdea: lesson.verseIdea,
    weeklyTheme: weekTheme(weekIndex),
    ministryTheme: SHANAH_2027_THEME,
    timingGuide: Q1_2027_TIMINGS[roomIndex],
    teacherAim: classPlan.goal,
    discipleshipOutcome: baseDiscipleshipOutcome(roomIndex),
    openingScript: `Welcome, Shanah Kids! Today we are growing in Christ through "${lesson.title}". Our church theme is ${SHANAH_2027_THEME}, so we are asking how this Scripture expands faith, character, and discipleship in daily life.`,
    storySummary: lesson.scenes.join(" "),
    media,
    teacherScript: script,
    prepChecklist,
    activityPlan: activities,
    scriptureMemoryExercises: memoryExercises,
    printableResources,
    parentTakeHome,
    youthFormationFocus: roomIndex === 3 ? youthFormationFocus(lesson.title) : undefined,
    ...(teenDifferentiation ? { teenDifferentiation } : {}),
  };
}

