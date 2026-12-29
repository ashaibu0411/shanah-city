// Real HTTP API, real isolated Postgres and local TLS Web Push receiver.
// No cloud databases or real device tokens; fail closed if these guards do not hold.
import assert from "node:assert/strict";
import { createECDH, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { createServer } from "node:https";
import { readFileSync, mkdirSync } from "node:fs";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import webpush from "web-push";
import { chromium } from "@playwright/test";
import { prisma } from "../src/lib/db";

const db = "postgresql://kids_qa:local_test_only@127.0.0.1:5432/kids_share_qa";
assert.equal(process.env.KIDS_CURRICULUM_DB_QA, "1");
assert.equal(process.env.DATABASE_URL, db);
assert.equal(process.env.DIRECT_URL, db);
assert.notEqual(process.env.MARRIAGE_E2E_ISOLATED, "1");
for (const env of ["APNS_KEY_P8", "APNS_KEY_ID", "APNS_TEAM_ID", "FIREBASE_SERVICE_ACCOUNT_JSON"]) {
  assert.ok(!process.env[env], "Real native transport credentials are prohibited");
}
const base = "http://127.0.0.1:3197";
const href = "/kids-ministry?tab=curriculum&room=youth";
const api = "/api/kids/ministry";
const permission = "kids.curriculum-share.2027-q1.youth";
const ids = ["manager", "forwarder", "teacher", "muted", "no-device", "outsider", "suspended", "push-off", "unverified"];
const id = (name: string) => "kids-qa-" + name;
const sessions = new Map<string, string>();
const devices = new Map<string, { key: ReturnType<typeof createECDH>; auth: Buffer }>();
const accepted: { name: string; url: string }[] = [];
const transportErrors: string[] = [];
let app: ChildProcess | undefined;

// Decrypt actual RFC 8291 aes128gcm payload from the local synthetic subscription.
function decrypt(body: Buffer, device: { key: ReturnType<typeof createECDH>; auth: Buffer }) {
  const salt = body.subarray(0, 16);
  const sender = body.subarray(21, 21 + body[20]);
  const encrypted = body.subarray(21 + body[20]);
  const derive = (ikm: Buffer, s: Buffer, info: Buffer, size: number) =>
    Buffer.from(hkdfSync("sha256", ikm, s, info, size));
  const ikm = derive(device.key.computeSecret(sender), device.auth,
    Buffer.concat([Buffer.from("WebPush: info\0"), device.key.getPublicKey(), sender]), 32);
  const cek = derive(ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = derive(ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12);
  const cipher = createDecipheriv("aes-128-gcm", cek, nonce);
  cipher.setAuthTag(encrypted.subarray(-16));
  const plain = Buffer.concat([cipher.update(encrypted.subarray(0, -16)), cipher.final()]);
  let end = plain.length - 1;
  while (plain[end] === 0) end--;
  assert.equal(plain[end], 2);
  return JSON.parse(plain.subarray(0, end).toString("utf8"));
}
const receiver = createServer({
  key: readFileSync("/tmp/kids-share-qa/key.pem"),
  cert: readFileSync("/tmp/kids-share-qa/cert.pem"),
}, async (req, res) => {
  try {
    const name = req.url?.slice(1) ?? "";
    const device = devices.get(name);
    assert.ok(device);
    assert.equal(req.method, "POST");
    assert.equal(req.headers["content-encoding"], "aes128gcm");
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const payload = decrypt(Buffer.concat(chunks), device);
    assert.equal(payload.url, href);
    accepted.push({ name, url: payload.url });
    res.writeHead(201).end();
  } catch (error) {
    transportErrors.push(String(error));
    res.writeHead(400).end();
  }
});

async function request(name: string | null, query = "", body?: object, status = 200) {
  const headers: Record<string, string> = {};
  if (name) headers.cookie = "shanah_session=" + sessions.get(name);
  if (body) headers["content-type"] = "application/json";
  const response = await fetch(base + api + query, {
    method: body ? "POST" : "GET", headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(90000),
  });
  const data = await response.json();
  assert.equal(response.status, status, JSON.stringify({ name, query, body, data }));
  return data;
}
const share = (name: string, targets: string[], allowForwarding = false, room = "youth", status = 200) =>
  request(name, "", { action: "share-curriculum", room, recipientIds: targets.map(id), allowForwarding }, status);
const access = (name: string) => request(name, "?curriculumShareAccess=1");
const revoke = (name: string, status = 200) => request(name, "", {
  action: "revoke-curriculum-forwarding", room: "youth", recipientId: id("forwarder"),
}, status);

async function main() {
  // A fresh dedicated database is mandatory. Nothing is deleted to make a DB fit.
  for (const count of await Promise.all([
    prisma.user.count(), prisma.session.count(), prisma.kidsVolunteerProfile.count(),
    prisma.pushSubscription.count(), prisma.nativePushToken.count(), prisma.pushInboxItem.count(),
    prisma.delegatedPermission.count(),
  ])) assert.equal(count, 0, "Expected a new empty QA database");
  receiver.listen(3198, "127.0.0.1");
  await once(receiver, "listening");
  const now = new Date();
  for (const name of ids) {
    const userId = id(name);
    await prisma.user.create({ data: {
      id: userId, name: "Synthetic " + name, email: userId + "@example.invalid",
      campusId: "qa-campus", passwordHash: "not-a-login-password", createdAt: now, updatedAt: now,
      notifyKids: name !== "muted", pushEnabled: name !== "push-off",
    } });
    const token = randomBytes(32).toString("hex");
    sessions.set(name, token);
    await prisma.session.create({ data: { token, userId, expiresAt: new Date(Date.now() + 3600000) } });
    if (name !== "outsider") await prisma.kidsVolunteerProfile.create({ data: {
      userId, userName: "Synthetic " + name, roles: [], onboardingComplete: true,
      ministryRole: name === "manager" ? "leader" : "teacher",
      accessStatus: name === "suspended" ? "suspended" : "active",
      safeguardingLeaderVerifiedAt: name === "unverified" ? null : now, updatedAt: now,
    } });
    if (["forwarder", "teacher", "muted", "push-off"].includes(name)) {
      const key = createECDH("prime256v1");
      key.generateKeys();
      const auth = randomBytes(16);
      devices.set(name, { key, auth });
      const endpoint = "https://127.0.0.1:3198/" + name;
      await prisma.pushSubscription.create({ data: {
        id: "qa-device-" + name, userId, endpoint, createdAt: now, updatedAt: now,
        subscription: { endpoint, keys: { p256dh: key.getPublicKey().toString("base64url"), auth: auth.toString("base64url") } },
      } });
    }
  }
  const vapid = webpush.generateVAPIDKeys();
  // Only pass local / synthetic configuration to the app. No secrets from CI.
  const env = { ...process.env, NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_SUBJECT: "mailto:qa@example.invalid", NEXT_TELEMETRY_DISABLED: "1",
    COMMUNICATIONS_KIDS_ENABLED: "false", NODE_ENV: "development" };
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "3197"], { env, stdio: "inherit" });
  let ready = false;
  for (let i = 0; i < 90; i++) {
    try { if ((await fetch(base + api, { signal: AbortSignal.timeout(10000) })).status === 401) { ready = true; break; } } catch {}
    assert.equal(app.exitCode, null, "App exited before QA");
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert.ok(ready, "API was not ready");
  await request(null, "?curriculumShareAccess=1", undefined, 401);
  await request("outsider", "?curriculumShareAccess=1", undefined, 403);
  await request("suspended", "?curriculumShareAccess=1", undefined, 403);
  assert.deepEqual(await access("manager"), { canDelegate: true, rooms: ["nursery", "preschool", "elementary", "youth"] });
  assert.deepEqual(await access("forwarder"), { canDelegate: false, rooms: [] });
  await share("forwarder", ["teacher"], false, "youth", 403);
  const list = await request("manager", "?curriculumShareRecipients=1&room=youth");
  assert.equal(list.canDelegate, true);
  assert.deepEqual(list.recipients.map((r: { id: string }) => r.id).sort(),
    ["forwarder", "teacher", "muted", "no-device", "push-off"].map(id).sort());
  for (const bad of ["outsider", "suspended", "unverified"]) await share("manager", [bad], true, "youth", 403);
  assert.equal(await prisma.pushInboxItem.count(), 0);
  assert.equal(await prisma.delegatedPermission.count(), 0);
  assert.deepEqual(await share("manager", ["forwarder", "muted", "no-device", "push-off"], false),
    { added: 4, alreadyShared: 0, pushDelivered: 1, forwardingGranted: 0 });
  assert.deepEqual(accepted.map(x => x.name), ["forwarder"]);
  assert.deepEqual(await share("manager", ["forwarder"], true),
    { added: 0, alreadyShared: 1, pushDelivered: 0, forwardingGranted: 1 });
  assert.deepEqual(await access("forwarder"), { canDelegate: false, rooms: ["youth"] });
  const grant = await prisma.delegatedPermission.findUniqueOrThrow({ where: { userId_permission: { userId: id("forwarder"), permission } } });
  assert.equal(grant.active, true);
  assert.equal(grant.grantedBy, id("manager"));
  assert.equal((await request("forwarder", "?curriculumShareRecipients=1&room=youth")).canDelegate, false);
  await request("forwarder", "?curriculumShareRecipients=1&room=nursery", undefined, 403);
  await request("forwarder", "?approvedTeam=1", undefined, 403);
  await share("forwarder", ["teacher"], false, "nursery", 403);
  await share("forwarder", ["teacher"], true, "youth", 403);
  await revoke("forwarder", 403);
  assert.deepEqual(await share("forwarder", ["teacher"]), { added: 1, alreadyShared: 0, pushDelivered: 1, forwardingGranted: 0 });
  assert.deepEqual(await share("forwarder", ["teacher"]), { added: 0, alreadyShared: 1, pushDelivered: 0, forwardingGranted: 0 });
  assert.deepEqual(await access("teacher"), { canDelegate: false, rooms: [] });
  assert.deepEqual(accepted.map(x => x.name), ["forwarder", "teacher"]);
  assert.deepEqual(transportErrors, []);
  const inbox = await prisma.pushInboxItem.findMany();
  assert.deepEqual(inbox.map(x => x.userId).sort(), ["forwarder", "teacher", "muted", "no-device", "push-off"].map(id).sort());
  assert.ok(inbox.every(x => x.href === href && x.dedupeKey.startsWith(permission.replace("kids.curriculum-share.", "kids-curriculum-share:").replace(".youth", ":youth:"))));
  assert.equal(await prisma.delegatedPermission.count(), 1);

  // Use the decrypted notification destination with authentic synthetic sessions.
  const browser = await chromium.launch();
  try {
    mkdirSync("test-results/kids-share-db", { recursive: true });
    for (const [name, width] of [["manager", 1440], ["forwarder", 390], ["teacher", 390]] as const) {
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      try {
        await context.addCookies([{ name: "shanah_session", value: sessions.get(name)!, url: base }]);
        const page = await context.newPage();
        await page.goto(base + accepted[0].url, { waitUntil: "domcontentloaded", timeout: 90000 });
        const teens = page.getByRole("button", { name: "Teens (12–19)", exact: true });
        await teens.waitFor({ timeout: 60000 });
        assert.equal(await teens.getAttribute("aria-pressed"), "true");
        const button = page.getByRole("button", { name: "Share Curriculum", exact: true });
        if (name !== "teacher") {
          await button.click({ timeout: 60000 });
          await page.getByRole("button", { name: "Send to 0 selected" }).waitFor();
          await page.getByRole("checkbox", { name: "Synthetic teacher · Teacher" }).waitFor({ timeout: 60000 });
          assert.equal(await page.getByRole("checkbox", { name: /Allow selected recipients to share/ }).count(), name === "manager" ? 1 : 0);
          if (name === "forwarder") {
            // The new curriculum library separates the Kids and Teens tracks.
            const kidsTrack = page.getByRole("button", { name: "Shanah Kids", exact: true });
            await kidsTrack.click();
            assert.equal(await kidsTrack.getAttribute("aria-pressed"), "true");
            const nursery = page.getByRole("button", { name: /^Nursery \(0[-–]2\)$/ });
            await nursery.click();
            assert.equal(await nursery.getAttribute("aria-pressed"), "true");
            assert.equal(await button.count(), 0);
            await teens.click();
            assert.equal(await teens.getAttribute("aria-pressed"), "true");
            await button.waitFor({ timeout: 60000 });
          }
        } else {
          assert.equal(await button.count(), 0);
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
        await page.screenshot({ path: "test-results/kids-share-db/" + name + ".png" });
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }

  await revoke("manager");
  assert.deepEqual(await access("forwarder"), { canDelegate: false, rooms: [] });
  await share("forwarder", ["teacher"], false, "youth", 403);
  assert.equal((await prisma.delegatedPermission.findUniqueOrThrow({ where: { userId_permission: { userId: id("forwarder"), permission } } })).active, false);
  assert.equal(await prisma.pushInboxItem.count(), 5);
  assert.equal(await prisma.kidsTeacherAssignment.count(), 0);
  assert.equal(await prisma.nativePushToken.count(), 0);
  console.log("PASS: authenticated API, real Postgres inbox and grant/revoke, denial, preference/no-device fallback, same-day dedupe, two decrypted loopback Web Push acceptances and classroom landing. No handset delivery claimed.");
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  app?.kill("SIGTERM");
  receiver.closeAllConnections();
  receiver.close();
  await prisma.$disconnect();
});
