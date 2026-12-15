import {
  GROWING_SERIES_ID,
  GROWING_SERIES_SECTIONS,
  type GrowingSeriesDaySeed,
} from "@/lib/couple-growing-types";

/** Day 1 is fully authored as a template. Days 2–31 are structure placeholders for ChatGPT import. */
export const BECOMING_ONE_DAY_1: GrowingSeriesDaySeed = {
  day: 1,
  title: "Created for Covenant",
  scriptureRef: "Genesis 2:24",
  body: [
    "From the beginning, marriage was never a casual arrangement. God joined man and woman so that two lives would become one faithful household under His care.",
    "Covenant love is more than romance; it is a promise to belong to each other when days are ordinary and when they are hard.",
    "Oneness does not erase personality. It invites two people to walk in the same direction with shared honor and shared hope.",
    "A God-centered marriage begins when both spouses remember that the Lord is present at the center of their union.",
    "Today, ask whether your daily choices treat marriage as disposable convenience or as holy covenant.",
    "The altar of marriage is built one faithful decision at a time — kindness, truthfulness, and returning to each other.",
  ].join(" "),
  marriageApplication:
    "Speak one sentence of covenant commitment to your spouse today, naming a specific way you will honor them this week.",
  prayerPoints: [
    "Lord, renew our understanding of marriage as Your covenant gift.",
    "Help us treat each other with honor when we feel tired or distracted.",
    "Guard our home from habits that quietly divide us.",
    "Teach us to invite You into ordinary conversations and decisions.",
    "Strengthen our resolve to keep returning to one another in love.",
  ],
  declaration: "We belong to God and to each other; our marriage is a covenant we will steward with care.",
  furtherStudy: ["Matthew 19:4–6", "Ephesians 5:31–33", "Malachi 2:14–16"],
  discussionQuestion:
    "What does “becoming one” look like in a practical decision we face this month?",
  assignment:
    "Write a short covenant note to your spouse (paper or message) and share it before the day ends.",
  published: true,
};

function placeholder(day: number, title: string): GrowingSeriesDaySeed {
  return {
    day,
    title,
    scriptureRef: "",
    body: "",
    marriageApplication: "",
    prayerPoints: ["", "", "", "", ""],
    declaration: "",
    furtherStudy: ["", "", ""],
    discussionQuestion: "",
    assignment: "",
    published: false,
  };
}

const PLACEHOLDER_TITLES: Record<number, string> = {
  2: "One Purpose Under God",
  3: "Leaving and Cleaving with Wisdom",
  4: "Companionship as Calling",
  5: "Building on the Rock",
  6: "Love That Honors",
  7: "Understanding Before Being Understood",
  8: "Speaking Life",
  9: "Seeing Your Spouse as God Sees",
  10: "Kindness in the Ordinary",
  11: "Listening as Love",
  12: "Truth Without Harshness",
  13: "Forgiving as We Have Been Forgiven",
  14: "Repair After Conflict",
  15: "Soft Answers and Steady Hearts",
  16: "Agreement in Prayer",
  17: "Faith When Answers Delay",
  18: "Spiritual Covering for One Another",
  19: "Worship in the Home",
  20: "Standing Together in Spiritual Battle",
  21: "Trust as Daily Practice",
  22: "Covenant Faithfulness",
  23: "Emotional Safety",
  24: "Honoring Boundaries with Love",
  25: "Intimacy Rooted in Respect",
  26: "A Shared Family Vision",
  27: "Stewardship of Time and Treasure",
  28: "Leaving a Legacy of Faith",
  29: "Serving Beyond Ourselves",
  30: "Passing Blessing to the Next Generation",
  31: "Covenant Renewal and Dedication",
};

export function becomingOneSeeds(): GrowingSeriesDaySeed[] {
  const days: GrowingSeriesDaySeed[] = [BECOMING_ONE_DAY_1];
  for (let day = 2; day <= 31; day += 1) {
    days.push(placeholder(day, PLACEHOLDER_TITLES[day] ?? `Day ${day}`));
  }
  return days;
}

export function sectionForDay(day: number) {
  return GROWING_SERIES_SECTIONS.find((section) => (section.days as readonly number[]).includes(day)) ?? null;
}

export function validateGrowingDayImport(raw: unknown): GrowingSeriesDaySeed {
  if (!raw || typeof raw !== "object") throw new Error("Each day must be an object.");
  const row = raw as Record<string, unknown>;
  const day = Number(row.day);
  if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error("Day must be 1–31.");
  const prayerPoints = Array.isArray(row.prayerPoints) ? row.prayerPoints.map(String) : [];
  const furtherStudy = Array.isArray(row.furtherStudy) ? row.furtherStudy.map(String) : [];
  if (prayerPoints.length !== 5) throw new Error(`Day ${day}: need exactly five prayer points.`);
  if (furtherStudy.length !== 3) throw new Error(`Day ${day}: need exactly three further-study Scriptures.`);
  const body = String(row.body ?? "").trim();
  const lines = body.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  if (body.length < 240 && lines.length < 5) {
    throw new Error(`Day ${day}: body needs 5–6 substantive lines.`);
  }
  return {
    day,
    title: String(row.title ?? "").trim(),
    scriptureRef: String(row.scriptureRef ?? "").trim(),
    body,
    marriageApplication: String(row.marriageApplication ?? "").trim(),
    prayerPoints: prayerPoints as GrowingSeriesDaySeed["prayerPoints"],
    declaration: String(row.declaration ?? "").trim(),
    furtherStudy: furtherStudy as GrowingSeriesDaySeed["furtherStudy"],
    discussionQuestion: String(row.discussionQuestion ?? "").trim(),
    assignment: String(row.assignment ?? "").trim(),
    published: row.published !== false,
  };
}

export function dayRecordId(day: number) {
  return `${GROWING_SERIES_ID}-day-${String(day).padStart(2, "0")}`;
}
