import Link from "next/link";

export default function BibleCopyrightPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 text-night-900 dark:text-sand-50">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-semibold">Scripture copyright</h1>
        <p className="text-sm leading-relaxed text-night-700 dark:text-sand-200">
          Scripture in the reader is free. Opening a passage does not ask for a gift, and giving is never required to read it.
        </p>
      </header>
      <section className="space-y-3 text-sm leading-relaxed text-night-800 dark:text-sand-100">
        <h2 className="font-display text-xl font-semibold">In this app</h2>
        <p>King James Version. Public domain. This text is not loaded from API.Bible.</p>
        <p>World English Bible. Public domain.</p>
        <p>American Standard Version (1901). Public domain.</p>
        <p>New King James Version, New Living Translation, and Amplified Bible are read from API.Bible when this server has the church key. The publisher notice returned with each passage is printed under that passage.</p>
        <p>
          Those three translations are provided through{" "}
          <a className="font-semibold underline" href="https://api.bible" rel="noreferrer">API.Bible</a>.
          The API key stays on the server. The wording is not sent to an AI model, and it is not placed on giving, Building Fund, or Covenant Partners pages.
        </p>
      </section>
      <section className="space-y-3 text-sm leading-relaxed text-night-800 dark:text-sand-100">
        <h2 className="font-display text-xl font-semibold">Other translations</h2>
        <p>NIV, ESV, NASB, and the Amplified Bible, Classic Edition are listed separately and are not displayed here. An optional Bible Gateway link appears only after one of them is chosen.</p>
      </section>
      <p className="text-sm">
        <Link href="/" className="font-semibold underline">Back to the church app</Link>
      </p>
    </main>
  );
}
