import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hub = readFileSync("src/components/vision/VisionCenterHub.tsx", "utf8");
const reader = readFileSync("src/components/vision/VisionDocument.tsx", "utf8");

assert.match(hub, /directory-page/, "Vision Center dashboard uses the shared directory width");
assert.match(hub, /reading-page/, "Vision document uses the shared reading column");
assert.match(hub, /grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3/, "Ministry cards should reflow responsively");
assert.match(hub, /<VisionDocument content=\{selected\.content\}/, "Detailed vision must render as formatted reading content");
assert.match(hub, /editingVision/, "Pastoral editing must be a deliberate action");
assert.match(reader, /text-\[17px\]/, "Mobile body text must be large enough to read");
assert.match(reader, /sm:text-\[18px\]/, "Desktop body text must be comfortably readable");
assert.match(reader, /font-semibold/, "Document section headings must have readable hierarchy");
assert.match(reader, /break-words/, "Long paragraphs must not overflow their containers");
assert.doesNotMatch(hub, /max-h-64|overflow-y-auto|lg:grid-cols-\[280px_1fr\]/, "No nested scroll panes or narrow reading sidebar");
assert.doesNotMatch(hub, /text-xs/, "Vision pages should not depend on tiny text");
const detailPage = readFileSync("src/app/leadership/vision/[planId]/page.tsx", "utf8");
const indexPage = readFileSync("src/app/leadership/vision/page.tsx", "utf8");
const notify = readFileSync("src/lib/vision-center-notify-server.ts", "utf8");
assert.match(hub, /<Link href=\{"\/leadership\/vision\/" \+ encodeURIComponent\(plan\.id\)\}/, "Ministry cards must open new plan routes");
assert.match(hub, /!planId && activeView === "visions" && <section aria-label="Ministry vision directory"/, "Plan pages must not repeat the directory");
assert.match(hub, /planId && selected &&/, "Plan details should render only on individual page");
assert.match(hub, /Back to all ministry visions/, "Plan pages must provide a clear return link");
assert.match(detailPage, /canReadVision/, "Dedicated page must enforce access server-side");
assert.match(detailPage, /notFound\(\)/, "Unauthorized plan access must not reveal content");
assert.match(indexPage, /encodeURIComponent\(plan\)/, "Old notification URLs must redirect to dedicated pages");
assert.match(notify, /"\/leadership\/vision\/" \+ encodeURIComponent\(planId\)/, "New notifications must deep-link directly");
assert.match(hub, /activeView === "feedback"/, "Feedback must have a dedicated view");
assert.match(hub, /activeView === "accountability"/, "Accountability must have a dedicated view");
assert.match(hub, /activeView === "reports"/, "Reports must have a dedicated view");
assert.match(hub, /feedbackByPlan/, "Feedback is grouped by the actual plan");
assert.match(hub, /!owner && view === "feedback"/, "Only owners see the feedback inbox");
assert.match(hub, /maxHeight: "none"/, "Long feedback can grow instead of nesting a scroll pane");
assert.match(indexPage, /view=\{selectedView\}/, "Index view is selected via linkable URL");
const css = readFileSync("src/components/vision/vision-center.css", "utf8");
assert.match(css, /\.vision-center-readable \.vision-index-nav/);
assert.match(css, /min-height: 44px/);
assert.match(css, /\.dark \.vision-center-readable \.vision-heading,[\s\S]*?background-color: #10264a/,
  "Dark mode keeps the white-text header on a true navy background instead of the gold accent token");
assert.match(css, /\.dark \.vision-center-readable \.vision-index-link\[aria-current="page"\]/,
  "Dark mode keeps the active section link's background and text contrast accessible");
console.log("Vision Center premium readable layout checks passed.");

const route = readFileSync("src/app/api/vision/plans/route.ts", "utf8");
const decisionRoute = route.slice(route.indexOf('if (action === "decide-comment")'), route.indexOf('if (action === "update-plan")'));
assert.match(hub, /aria-pressed=\{c\.decision === decision\}/, "The persisted choice is visibly and semantically selected");
assert.match(hub, /disabled=\{busy \|\| c\.decision === decision\}/, "A saved choice cannot be clicked again");
assert.match(hub, /Saving decision…/);
assert.match(hub, /setSelected\(plan =>[\s\S]*?entry\.id === saved\.id \? saved : entry/, "Apply the server-confirmed update to the matching card");
assert.match(hub, /decisionError\?\.commentId === c\.id && <p role="alert"/);
for (const decision of ["accepted", "deferred", "declined"]) {
  assert.ok(css.includes('.vision-decision-button[aria-pressed="true"][data-decision="' + decision + '"]'));
  assert.ok(css.includes('.dark .vision-center-readable .vision-decision-button[aria-pressed="true"][data-decision="' + decision + '"]'));
}
assert.match(decisionRoute, /prisma\.\$transaction/);
assert.match(decisionRoute, /decision: \{ not: decision \}/, "Concurrent same-decision requests must not rewrite the row");
assert.match(decisionRoute, /changed\.count \? await tx\.visionAuditEvent\.create/);
assert.match(decisionRoute, /if \(result\.auditEvent && result\.comment\.authorId !== user\.id\) await notifyVisionLeader/, "Only a real decision transition can send a notification");
console.log("Vision Center decision selection and duplicate-write guards passed.");
