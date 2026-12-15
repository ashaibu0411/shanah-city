export function choice(id, label) {
  return { id, label };
}

export function q(o) {
  const choices = [choice("a", o.a), choice("b", o.b), choice("c", o.c), choice("d", o.d)];
  const labels = choices.map((c) => c.label.trim().toLowerCase());
  if (new Set(labels).size !== 4) {
    throw new Error(`Duplicate choices in ${o.id}: ${labels.join(" | ")}`);
  }
  if (!["a", "b", "c", "d"].includes(o.correct)) {
    throw new Error(`Bad correct id for ${o.id}`);
  }
  return {
    id: o.id,
    category: o.category,
    difficulty: o.difficulty,
    question: o.question,
    choices,
    correctChoiceId: o.correct,
    scriptureRef: o.scriptureRef,
    translation: o.translation || "ESV paraphrase noted where used",
    explanation: o.explanation,
    takeaway: o.takeaway,
    status: o.status || "review",
  };
}

export function fromRows(category, rows, { skipIds = new Set(), start = 1 } = {}) {
  const out = [];
  let n = start;
  for (const row of rows) {
    const id = `trivia-${category}-${String(n).padStart(3, "0")}`;
    n += 1;
    if (skipIds.has(id)) continue;
    const [question, a, b, c, d, correct, scriptureRef, explanation, takeaway, difficulty] = row;
    out.push(
      q({
        id,
        category,
        difficulty: difficulty || "beginner",
        question,
        a,
        b,
        c,
        d,
        correct,
        scriptureRef,
        explanation,
        takeaway,
        status: "review",
      }),
    );
  }
  return out;
}
