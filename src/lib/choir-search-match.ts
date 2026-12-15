/** First-character / prefix matching for lightweight worship search (no AI). */
export function worshipSearchMatches(haystack: string | null | undefined, query: string): boolean {
  const text = (haystack ?? "").trim().toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q || !text) return false;
  if (text.startsWith(q)) return true;
  return text.split(/[\s\-_/|,.:;]+/).some((token) => token.startsWith(q));
}

export function worshipSearchMatchesAny(fields: Array<string | null | undefined>, query: string): boolean {
  return fields.some((field) => worshipSearchMatches(field, query));
}
