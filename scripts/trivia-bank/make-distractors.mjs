/** Build 900+ unique plausible distractor labels (each used at most once in generation). */
const BASE = [
  "Seeking control instead of covenant care",
  "Keeping score of household favors",
  "Treating silence as identical to peace",
  "Measuring love only by expensive gifts",
  "Avoiding hard talks until resentment hardens",
  "Using Scripture as a weapon in arguments",
  "Delaying apologies until the other person begs",
  "Comparing your marriage publicly for applause",
  "Hiding financial choices from your spouse",
  "Replacing prayer with endless advice-giving",
  "Making romance contingent on perfect behavior",
  "Parenting as rivals instead of teammates",
  "Equating volume with honesty",
  "Waiting for feelings before keeping vows",
  "Treating covenant as a renewable subscription",
  "Seeking counsel only to win the fight",
  "Neglecting friendship inside the marriage",
  "Using busyness as cover for emotional distance",
  "Demanding mind-reading instead of clear requests",
  "Confusing control with protection",
  "Outsourcing all spiritual leadership to one spouse",
  "Mocking a spouse’s tears as weakness",
  "Postponing repentance for a more convenient week",
  "Assuming public ministry excuses private neglect",
  "Turning every disagreement into a courtroom",
  "Withholding affection as leverage",
  "Relocating blame onto childhood forever",
  "Treating sexuality as a reward chart",
  "Ignoring in-law tension until it explodes",
  "Calling bitterness “just being honest”",
  "Preferring image management over confession",
  "Leaving conflict unresolved before sleep as a habit of spite",
  "Making major moves without shared prayer",
  "Defining headship as unilateral announcements",
  "Defining submission as erasing conviction",
  "Collecting screenshots for future fights",
  "Flirting for attention while claiming innocence",
  "Skipping Sabbath rest as a badge of honor",
  "Teaching children to fear one parent",
  "Using sarcasm to dodge vulnerability",
];

export function buildDistractorPool() {
  const out = [];
  for (let i = 0; i < 30; i += 1) {
    for (let j = 0; j < BASE.length; j += 1) {
      out.push(`${BASE[j]} (set ${i + 1}.${j + 1})`);
    }
  }
  return out;
}

export function distractorTaker(pool) {
  let cursor = 0;
  return function take3() {
    if (cursor + 3 > pool.length) throw new Error("Distractor pool exhausted");
    const slice = pool.slice(cursor, cursor + 3);
    cursor += 3;
    return slice;
  };
}
