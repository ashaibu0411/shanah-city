import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  devotionIdFromReadyUrl,
  devotionReadyDedupeKey,
  isDevotionInAppDuplicate,
  legacyDevotionDeliveryKey,
} from "../src/lib/push-delivery-utils";

const devotionId = "dev-1796177504975";
const url = `/devotions/${devotionId}`;

test("the devotion claim is one key per member, devotion, and type", () => {
  assert.equal(devotionReadyDedupeKey(devotionId), "devotion:dev-1796177504975:ready");
  assert.equal(devotionIdFromReadyUrl(url), devotionId);
  assert.equal(devotionIdFromReadyUrl("/devotions"), null);
  assert.equal(legacyDevotionDeliveryKey(url), "devotion-delivery:/devotions/dev-1796177504975");
});

test("the visible push copy of a devotion is a duplicate of the feed item", () => {
  assert.equal(
    isDevotionInAppDuplicate({
      dedupeKey: "2026-12-05:/devotions/dev-1796177504975:New devotion ready",
      title: "New devotion ready",
      href: url,
    }),
    true,
  );
  assert.equal(
    isDevotionInAppDuplicate({
      dedupeKey: "devotion:dev-1796177504975:ready",
      title: "New devotion ready",
      href: url,
    }),
    true,
  );
  assert.equal(
    isDevotionInAppDuplicate({
      dedupeKey: legacyDevotionDeliveryKey(url),
      title: "New devotion ready",
      href: url,
    }),
    true,
  );
});

test("other scheduled notices stay visible", () => {
  for (const record of [
    { title: "Worship rehearsal reminder", href: "/worship", dedupeKey: "2026-12-05:/worship:Worship rehearsal reminder" },
    { title: "Morning Prayer Begins in 2 Minutes", href: "/live", dedupeKey: "2026-12-05:/live:Morning Prayer Begins in 2 Minutes" },
    { title: "Fasting guide", href: "/fasting", dedupeKey: "2026-12-05:/fasting:Fasting guide" },
    { title: "Marriage counseling", href: "/marriage", dedupeKey: "2026-12-05:/marriage:Marriage counseling" },
    { title: "Vision 2027", href: "/vision", dedupeKey: "2026-12-05:/vision:Vision 2027" },
    { title: "New message", href: "/messages", dedupeKey: "2026-12-05:/messages:New message" },
  ]) {
    assert.equal(isDevotionInAppDuplicate(record), false, record.title);
  }
});

test("a successful devotion delivery does not write a second inbox row", () => {
  const source = readFileSync(new URL("../src/lib/push-server.ts", import.meta.url), "utf8");
  assert.match(source, /if \(!independentInbox && !devotionDedupe\)/);
  assert.match(source, /legacyDevotionDeliveryKey\(payload\.url\)/);
  assert.match(source, /devotionReadyDedupeKey\(devotionId\)/);
  assert.match(source, /claimed && !userDelivered/);
  assert.match(source, /for \(const record of deliveryTokens\)/);
});

test("the 7:30 Denver devotion schedule is unchanged", () => {
  const cron = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
    crons: { path: string; schedule: string }[];
  };
  const devotion = cron.crons
    .filter((item) => item.path === "/api/cron/publish-devotions")
    .map((item) => item.schedule);
  assert.deepEqual(devotion, [
    "25,35,45,55 13 * * *",
    "5,15,25,35,45,55 14 * * *",
    "5,15 15 * * *",
  ]);
  for (const path of [
    "/api/cron/fasting-guide",
    "/api/cron/morning-prayer",
    "/api/cron/evening-prayer",
    "/api/cron/worship-reminders",
    "/api/cron/marriage-premarital-reminders",
    "/api/cron/vision-reminders",
  ]) {
    assert.equal(cron.crons.some((item) => item.path === path), true, path);
  }
});
