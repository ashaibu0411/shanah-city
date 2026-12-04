/**
 * Confirmed synthetic Community records from the premium fixture.
 * A display name alone is not enough. The QA email domain, the fixture
 * media path, or the fixture's synthetic copy must also match.
 */

const QA_AUTHOR = /^QA Member [A-Z]$/;
const QA_EMAIL = /@shanah-city-qa\.invalid$/i;
const QA_MEDIA = /qa-v5-synthetic/i;
const QA_COPY =
  /synthetic worship clip|synthetic testimony|synthetic qa|worship night snapshot \(synthetic qa asset\)/i;

export type CommunityQaCandidate = {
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
  const author = record.author?.trim() ?? "";
  const text = `${record.content ?? ""} ${record.caption ?? ""}`.trim();
  const media = [record.mediaUrl, ...(record.mediaItems ?? []).map((item) => item.url)]
    .filter(Boolean)
    .join(" ");
  if (QA_MEDIA.test(media)) return true;
  if (QA_AUTHOR.test(author) && QA_COPY.test(text)) return true;
  return false;
}
