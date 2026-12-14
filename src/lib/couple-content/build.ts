import type { GameContentItem } from "@/lib/couple-game-catalog";

export type BuiltRecord = GameContentItem & {
  kind: "question" | "card" | "activity" | "date-idea" | "challenge" | "devotional" | "intimacy";
  audience: "couple" | "intimacy";
  status: "draft" | "reviewed" | "published" | "archived" | "restricted";
  title: string;
  body: Record<string, unknown>;
};

export function lines(
  prefix: string,
  formatId: string,
  category: BuiltRecord["category"],
  kind: BuiltRecord["kind"],
  prompts: string[],
  options?: { status?: BuiltRecord["status"]; audience?: BuiltRecord["audience"]; title?: string; body?: Record<string, unknown> },
): BuiltRecord[] {
  return prompts.map((raw, index) => {
    const [prompt, left, right] = raw.split(" || ");
    const squares = raw.startsWith("board:")
      ? raw
          .slice(6)
          .split("|")
          .slice(1)
          .map((label, squareIndex) => ({ id: `s${squareIndex + 1}`, label: label.trim() }))
      : undefined;
    const text = squares ? raw.split("|")[0].replace(/^board:/, "").trim() : prompt.trim();
    return {
      id: `${prefix}-${String(index + 1).padStart(3, "0")}`,
      formatId,
      category,
      prompt: text,
      kind,
      audience: options?.audience ?? (category === "intimacy" ? "intimacy" : "couple"),
      status: options?.status ?? (category === "intimacy" ? "restricted" : "published"),
      title: options?.title ?? "",
      body: options?.body ?? {},
      choices:
        left && right
          ? [
              { id: "a", label: left.trim() },
              { id: "b", label: right.trim() },
            ]
          : undefined,
      squares,
    };
  });
}
