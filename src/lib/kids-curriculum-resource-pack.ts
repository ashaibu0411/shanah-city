import { Q1_2027_LESSONS, Q1_2027_ROOMS, Q1_2027_TIMINGS } from "@/lib/kids-curriculum-2027-q1";

import { teenStudyForDate, TEENS_CURRICULUM_LABEL } from "@/lib/kids-teen-differentiation";

export const SHANAH_2027_THEME = "Expansion";
// Keep the original dated resource IDs and review history; January 3 is a joint service.
export const Q1_2027_FAMILY_SERVICE_DATE = "2027-01-03";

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
  teenStudy?: ReturnType<typeof teenStudyForDate>;
  coloring?: { preview: string; download: string; href: string };
  materials: string;
  question: string;
  prayer: string;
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

export function curriculumQuarterSummary(roomIndex = 0): CurriculumWeekSummary[] {
  return Q1_2027_LESSONS.map((lesson, weekIndex) => {
    const content = roomIndex === 3 ? teenStudyForDate(lesson.date) : lesson;
    return {
      weekIndex,
      date: lesson.date,
      title: content.title,
      passage: content.passage,
      verse: content.verse,
      theme: weekTheme(weekIndex),
    };
  });
}

export function curriculumWeekBySlug(weekSlug: string) {
  const match = /^week-(\d{2})$/i.exec(weekSlug.trim());
  if (!match) return null;
  const weekIndex = Number(match[1]) - 1;
  if (!Number.isInteger(weekIndex) || weekIndex < 0 || weekIndex >= Q1_2027_LESSONS.length) return null;
  return { weekIndex, lesson: Q1_2027_LESSONS[weekIndex] };
}

/** Scheduled class sessions, excluding the joint family service. Original week IDs are stable. */
export function curriculumClassroomSummary(roomIndex = 0): CurriculumWeekSummary[] {
  return curriculumQuarterSummary(roomIndex).filter(item => item.date !== Q1_2027_FAMILY_SERVICE_DATE);
}

/** Old January 3 classroom bookmarks open the first scheduled class instead. */
export function curriculumInitialClassroomWeek(weekSlug?: string) {
  const requested = weekSlug ? curriculumWeekBySlug(weekSlug) : null;
  const classes = curriculumClassroomSummary();
  return requested && classes.some(item => item.weekIndex === requested.weekIndex)
    ? requested.weekIndex
    : classes[0].weekIndex;
}

export function curriculumRoomIndexBySlug(roomSlug: string) {
  const index = ROOM_SLUGS.indexOf(roomSlug.trim().toLowerCase() as (typeof ROOM_SLUGS)[number]);
  return index >= 0 ? index : null;
}

export function buildClassroomResourcePack(weekIndex: number, roomIndex: number): ClassroomResourcePack {
  const lesson = Q1_2027_LESSONS[weekIndex];
  if (!lesson) throw new Error("Unknown curriculum week");
  if (!Q1_2027_ROOMS[roomIndex]) throw new Error("Unknown curriculum room");
  if (roomIndex === 3) return buildTeenPack(weekIndex, lesson.date);
  const classPlan = lesson.classes[roomIndex];
  const roomLabel = Q1_2027_ROOMS[roomIndex];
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

  const prepChecklist = [
    `Read ${lesson.passage} slowly and note the discipleship objective for ${roomLabel}.`,
    `Preview the story media and verify age appropriateness before class start.`,
    `Prepare materials: ${classPlan.materials}.`,
    "Set up the classroom for inclusion: visual cues, movement space, and sensory support.",
    `Prepare memory activity focused on ${lesson.verse}.`,
    "Pray for each child by name and for family discipleship follow-up.",
  ];

  const activities = [
    classPlan.activity,
    roomIndex <= 1
      ? "Use a guided drawing/trace page tied to the Bible story scene."
      : "Run a discussion + scenario worksheet for practical Christian living choices.",
    "Pair-share one action step to practice this week at home or school.",
  ];

  const memoryExercises = [
    scripturePrompt,
    roomIndex <= 1
      ? "Call-and-response: teacher says half a phrase, class repeats."
      : "Context check: identify who is speaking, to whom, and why the verse matters.",
    "Family repeat: practice verse with a parent/guardian before bedtime.",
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
      recommendedUse: "Play selected segment and pause to connect with memory verse and response activity.",
    },
  ];

  const coloring = { href: `${printableHref}?resource=coloring`, preview: `${printableHref}/coloring?format=png`, download: `${printableHref}/coloring` };
  const printableResources: CurriculumPrintResource[] = [
    { title: "Bible story coloring page", description: "Original black-and-white, one-page US Letter coloring sheet. Preview, print or download a PDF.", href: coloring.href },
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
    familyAction: "Choose one simple action this week that shows faith through love at home, school, or church.",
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
    coloring, materials: classPlan.materials, question: classPlan.question, prayer: roomIndex === 0 ? "Thank You, Jesus. Amen." : lesson.prayer,
  };
}


function buildTeenPack(weekIndex: number, date: string): ClassroomResourcePack {
  const study = teenStudyForDate(date);
  const base = printableBaseHref(weekIndex, 3);
  const materials = "Bibles, pens, reflection paper and shared study sheets. No personal disclosures required.";
  const teacherScript: CurriculumScriptSegment[] = [
    { title: "Welcome and check in", minutes: 5, guidance: "Welcome learners and invite optional reflection. Introduce " + study.title + "." },
    { title: "Read and examine Scripture", minutes: 10, guidance: study.context + " Read " + study.passage + " together. " + study.story },
    { title: "Case workshop", minutes: 15, guidance: study.caseStudy + " Lead one shared group activity: " + study.activity + " Keep all learners supervised." },
    { title: "Reflect and apply", minutes: 10, guidance: study.question + " Invite voluntary private reflection. Weekly challenge: " + study.weeklyChallenge },
    { title: "Prayer and next steps", minutes: 5, guidance: study.prayer + " Invite voluntary reflection; do not assign older students supervisory roles." },
  ];
  return {
    weekIndex, roomIndex: 3, roomLabel: TEENS_CURRICULUM_LABEL, date,
    title: study.title, passage: study.passage, verse: study.verse, verseIdea: study.coreTruth,
    weeklyTheme: weekTheme(weekIndex), ministryTheme: SHANAH_2027_THEME, timingGuide: Q1_2027_TIMINGS[3],
    teacherAim: study.coreTruth, discipleshipOutcome: "Learners explain the passage in context and apply its truth to a realistic decision: " + study.question,
    openingScript: "Welcome, Shanah Teens. Today we will examine " + study.passage + " and apply it to real decisions.",
    storySummary: study.story, media: [{ label: study.videoLabel, url: study.video, source: "BibleProject", recommendedUse: "Teacher preview first; use as study context or a short opening segment, then read the actual passage together." }], teacherScript, materials, question: study.question, prayer: study.prayer,
    prepChecklist: [
      "Read " + study.passage + " in context and prepare to welcome questions.",
      "Review the historical context and distinguish the text from our application.",
      "Print the study worksheet or prepare pens and reflection paper.",
      "Prepare the fictional case and one shared discussion activity.",
      "Review existing safeguarding and escalation procedures; use supervised discussion.",
      "Pray for the learners and prepare an optional weekly challenge.",
    ],
    activityPlan: [study.caseStudy, study.question, study.activity],
    scriptureMemoryExercises: [
      "Read " + study.verse + " in context and summarize it in your own words.",
      "Explain how it connects to " + study.title + " without quoting a verse out of context.",
      "Write one practical implication and an explanation you could share respectfully.",
    ],
    printableResources: [
      { title: "Teacher study & facilitation guide", description: "45-minute lesson with context, case discussion and one shared activity.", href: base + "?resource=script" },
      { title: "Teen Bible study worksheet", description: "Original Scripture reflection, realistic case and a weekly challenge.", href: base + "?resource=worksheet" },
      { title: "Scripture reflection card", description: "Read in context, explain the core truth and plan a practical response.", href: base + "?resource=memory" },
      { title: "Case study & discussion guide", description: "Lesson-specific fictional scenario and a shared group activity.", href: base + "?resource=activity" },
    ],
    parentTakeHome: {
      title: study.title + " — Teens family discussion",
      summary: "This week in Shanah Teens, we study " + study.passage + ". " + study.coreTruth,
      prayerPrompt: study.prayer, memoryPractice: "Read " + study.verse + " together and discuss its context.",
      familyAction: study.takeHome + " Invite voluntary discussion; respect privacy.",
      href: parentBaseHref(weekIndex, 3),
    },
    youthFormationFocus: youthFormationFocus(study.title), teenStudy: study,
  };
}
