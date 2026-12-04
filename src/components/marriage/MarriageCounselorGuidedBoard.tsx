import Link from "next/link";
import type { GuidedCounselingBoard } from "@/lib/marriage-guided-workflow";

export function MarriageCounselorGuidedBoard({ board }: { board: GuidedCounselingBoard }) {
  const actionable = board.queues.filter((queue) => queue.id !== "completed");
  const completed = board.queues.find((queue) => queue.id === "completed");

  if (actionable.length === 0 && !completed) {
    return (
      <section className="reading-section">
        <h2 className="text-lg font-semibold">Nothing is waiting on you</h2>
        <p className="mt-2 text-base leading-relaxed text-night-800 dark:text-sand-200">
          Assigned couples are still working through their lessons. You will see a review here when an assessment or homework submission needs you.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      {actionable.map((queue) => (
        <section key={queue.id} aria-labelledby={`guided-${queue.id}`}>
          <h2 id={`guided-${queue.id}`} className="text-lg font-semibold">
            {queue.title}
          </h2>
          <ul className="mt-3 divide-y divide-night-900/10 dark:divide-white/10">
            {queue.tasks.map((task) => (
              <li key={task.id} className="py-4">
                <p className="font-semibold">{task.coupleNames}</p>
                <p className="mt-1 text-base">{task.sessionTitle}</p>
                <p className="mt-1 text-base leading-relaxed text-night-800 dark:text-sand-200">
                  {task.assessmentStatus}. {task.outstanding}.
                </p>
                {task.lastActivityAt ? (
                  <p className="mt-1 text-sm text-night-700 dark:text-sand-300">
                    Last activity {new Date(task.lastActivityAt).toLocaleString()}
                  </p>
                ) : null}
                <Link href={task.primaryHref} className="marriage-c3m-btn-primary mt-3 inline-flex min-h-[44px] items-center px-4">
                  {task.primaryLabel}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {completed ? (
        <details>
          <summary className="cursor-pointer text-base font-semibold">Completed journeys ({completed.tasks.length})</summary>
          <ul className="mt-3 space-y-2">
            {completed.tasks.map((task) => (
              <li key={task.id}>
                <Link href={task.primaryHref} className="text-base font-semibold text-clay-800 underline dark:text-clay-300">
                  {task.coupleNames}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
