import type { BuiltRecord } from "@/lib/couple-content/build";

const teaching = `**A shared table**

Marriage is not a second church service. It is a household where truth can be spoken without an audience.

**Prayer points**
1. For patience in the next ordinary evening.
2. For words that heal instead of score.

**Daily declaration**
We can tell the truth and stay.

**Further study**
Read Colossians 3 slowly and notice what it asks of a household.`;

export const DEVOTION_CONTENT: BuiltRecord[] = [
  {
    id: "mdev-001",
    formatId: "devotional",
    category: "faith",
    prompt: "A marriage devotion on telling the truth without keeping score.",
    kind: "devotional",
    audience: "couple",
    status: "draft",
    title: "Truth without a scoreboard",
    body: {
      scripture: "Colossians 3:12-14",
      teaching,
      discussion: ["Where did we keep score this week?", "What would a gentle answer have sounded like?"],
      prayer: ["Patience for tonight", "Courage to apologize first if it is ours"],
      declaration: "We can tell the truth and stay.",
      furtherStudy: "Read the whole of Colossians 3 and notice the household instructions.",
      activity: "Each name one irritation you will not bring up as a weapon this week.",
    },
  },
  {
    id: "mdev-002",
    formatId: "devotional",
    category: "faith",
    prompt: "A marriage devotion on rest as something you guard for one another.",
    kind: "devotional",
    audience: "couple",
    status: "draft",
    title: "Rest you guard",
    body: {
      scripture: "Psalm 127:1-2",
      teaching: "**Rest is not an accident**\n\nA household that never stops will start speaking in sharp sentences.\n\n**Prayer points**\n1. For a pace that fits two human beings.\n2. For the humility to leave some work unfinished.\n\n**Daily declaration**\nWe do not have to earn the right to sit down.\n\n**Further study**\nRead Mark 6:30-32 and notice that rest was commanded, not hinted.",
      discussion: ["What work are we treating as more urgent than we are?"],
      prayer: ["A quieter evening"],
      declaration: "We do not have to earn the right to sit down.",
      furtherStudy: "Mark 6:30-32",
      activity: "Choose one block of twenty minutes this week that is not for productivity.",
    },
  },
];
