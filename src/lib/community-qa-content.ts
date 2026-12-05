/**
 * Confirmed synthetic Community records from the premium fixture.
 * Matching uses fixture media paths, known fixture author ids, and the
 * fixture email domain. A display name or ordinary member sentence is not enough.
 */

const QA_AUTHOR = /^QA Member [A-Z]$/;
const QA_EMAIL = /@shanah-city-qa\.invalid$/i;
const QA_MEDIA = /qa-v5-synthetic/i;
const QA_AUTHOR_IDS = new Set([
  "user-1794621435565",
  "user-1794620940644",
  "user-1794620313362",
  "user-1794619985748",
]);
const QA_COPY =
  /synthetic worship clip|synthetic testimony|synthetic qa|worship night snapshot \(synthetic qa asset\)/i;

export type CommunityQaCandidate = {
  authorId?: string | null;
  author?: string | null;
  content?: string | null;
  caption?: string | null;
  mediaUrl?: string | null;
  mediaItems?: Array<{ url?: string | null }> | null;
};

export function isConfirmedCommunityQaAuthorEmail(email?: string | null) {
  return Boolean(email && QA_EMAIL.test(email.trim()));
}

export function isConfirmedCommunityQaContent(record: CommunityQaCandidate) {
  if (record.authorId && QA_AUTHOR_IDS.has(record.authorId)) return true;
  const author = record.author?.trim() ?? "";
  const text = `${record.content ?? ""} ${record.caption ?? ""}`.trim();
  const media = [record.mediaUrl, ...(record.mediaItems ?? []).map((item) => item.url)]
    .filter(Boolean)
    .join(" ");
  if (QA_MEDIA.test(media)) return true;
  if (QA_AUTHOR.test(author) && QA_COPY.test(text)) return true;
  return false;
}
