import Link from "next/link";
import type { parseChatSetlist } from "@/lib/worship-chat-setlist";

export function ChatSetlist({ plan }: { plan: NonNullable<ReturnType<typeof parseChatSetlist>> }) {
  return (
    <section className="connect-setlist" aria-label="Service setlist">
      <strong>{plan.name}</strong>
      <p>{plan.when}</p>
      <p>{plan.total} assigned {plan.total === 1 ? "song" : "songs"}</p>
      {plan.songs.length > 0 && (
        <ol>
          {plan.songs.map((song, index) => (
            <li key={index}>
              <span>{song.title}{song.artist && <small>{song.artist}</small>}</span>
              {song.key && <b aria-label={"Key " + song.key}>{song.key}</b>}
            </li>
          ))}
        </ol>
      )}
      {plan.total > plan.songs.length && <p>+{plan.total - plan.songs.length} more in the setlist</p>}
      <Link href={plan.href} onClick={event => event.stopPropagation()}>Open Setlist &amp; Practice</Link>
    </section>
  );
}
