import Link from "next/link";
import { visionCommentHref, visionSubmissionHref } from "@/lib/vision-review-notifications";

type MinutesComment = {
  id: string; kind: string; sectionKey: string; body: string; decision: string;
  decisionNote?: string | null; createdAt: string | Date;
};
type MinutesReview = {
  id: string; userId: string; submittedAt?: string | Date | null;
  capacity?: string | null; proposal?: string | null; supportNeeds?: string | null;
};
const dateLabel = (date: string | Date) => new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Denver" });

function topicLabel(key: string) {
  if (key === "general") return "General feedback";
  if (key.startsWith("calendar:")) return key.slice(9) + " 2027 calendar";
  return key;
}

/** A reading view of the original records, not an AI summary or a new decision. */
export function VisionReviewerMinutes({ name, planId, comments, reviews = [] }: {
  name: string; planId: string; comments: readonly MinutesComment[]; reviews?: readonly MinutesReview[];
}) {
  const topics = new Map<string, MinutesComment[]>();
  const ordered = [...comments].sort((a,b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id.localeCompare(b.id));
  for (const comment of ordered) {
    const items = topics.get(comment.sectionKey) ?? [];
    items.push(comment);
    topics.set(comment.sectionKey, items);
  }
  const pending = comments.filter(c => c.kind === "idea" && c.decision === "pending").length;
  return <article className="vision-reviewer-minutes" aria-label={"Feedback by " + name}>
    <header>
      <h3>{name}</h3>
      <p className="vision-minutes-meta">{comments.length} {comments.length === 1 ? "comment" : "comments"}{reviews.length ? " · " + reviews.length + " submitted " + (reviews.length === 1 ? "review" : "reviews") : ""}{pending ? " · " + pending + " pending" : ""}</p>
    </header>
    <div className="vision-minutes-body">
      {reviews.map(review => <div key={review.id} className="vision-minutes-topic">
        <h4>Submitted review</h4>
        {([["Delivery capacity", review.capacity === "full" ? "Can deliver" : review.capacity === "with_support" ? "Needs support" : review.capacity === "revised" ? "Recommends revised approach" : review.capacity], ["Proposals", review.proposal], ["Support needed", review.supportNeeds]] as const).filter(([,value]) => value).map(([label,value]) => <p key={label}><strong>{label}: </strong><span>{value}</span></p>)}
      </div>)}
      {Array.from(topics, ([key, items]) => <div className="vision-minutes-topic" key={key}>
        <h4>{topicLabel(key)}</h4>
        {items.map(c => <p key={c.id}><span>{c.body}</span></p>)}
      </div>)}
    </div>
    <details className="vision-minutes-sources">
      <summary>Original feedback &amp; decisions ({comments.length + reviews.length})</summary>
      {reviews.map(r => <p key={r.id} className="vision-minutes-source"><Link href={visionSubmissionHref(planId,r.userId)}>Open original review</Link>{r.submittedAt ? <span> · {dateLabel(r.submittedAt)}</span> : null}</p>)}
      {ordered.map(c => <div key={c.id} className="vision-minutes-source">
        <p className="vision-minutes-meta">{topicLabel(c.sectionKey)} · {c.kind === "idea" ? "Suggestion" : "Question"} · {dateLabel(c.createdAt)}</p>
        <p className="vision-minutes-source-text">{c.body}</p>
        <p className="vision-minutes-meta">Decision: {c.decision}{c.decisionNote ? " — " + c.decisionNote : ""}</p>
        <Link href={visionCommentHref(planId,c.id)}>Read &amp; respond</Link>
      </div>)}
    </details>
  </article>;
}
