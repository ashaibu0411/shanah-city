import Link from "next/link";

export default function BibleCopyrightPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 text-night-900 dark:text-sand-50">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-semibold">Scripture copyright</h1>
        <p className="text-sm leading-relaxed text-night-700 dark:text-sand-200">
          The reader keeps the passage you opened when you change translations. It does not leave the app on its own.
        </p>
      </header>
      <section className="space-y-3 text-sm leading-relaxed text-night-800 dark:text-sand-100">
        <h2 className="font-display text-xl font-semibold">In this app</h2>
        <p>King James Version. Public domain.</p>
        <p>World English Bible. Public domain.</p>
        <p>American Standard Version (1901). Public domain.</p>
      </section>
      <section className="space-y-3 text-sm leading-relaxed text-night-800 dark:text-sand-100">
        <h2 className="font-display text-xl font-semibold">NKJV, NLT, and AMP</h2>
        <p>
          These three are selected for Shanah City. They stay unread in the app until API.Bible confirms that the Starter license covers this church app, including giving and the Building Fund. When a passage is shown, the publisher notice returned with that passage is printed under it.
        </p>
        <p>
          Scripture requests for those translations are made through{" "}
          <a className="font-semibold underline" href="https://api.bible" rel="noreferrer">API.Bible</a>.
          The API key stays on the server.
        </p>
      </section>
      <section className="space-y-3 text-sm leading-relaxed text-night-800 dark:text-sand-100">
        <h2 className="font-display text-xl font-semibold">Other translations</h2>
        <p>NIV, ESV, NASB, and the Amplified Bible, Classic Edition are identified in the reader and are not displayed here. An optional Bible Gateway link is shown only after you choose one of them.</p>
      </section>
      <p className="text-sm">
        <Link href="/" className="font-semibold underline">Back to the church app</Link>
      </p>
    </main>
  );
}
