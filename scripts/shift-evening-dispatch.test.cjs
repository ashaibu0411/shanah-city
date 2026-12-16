// Simulate the actual cron handler's dispatch loop without any DB or push connection.
// Run in its own process: node --import tsx scripts/shift-evening-dispatch.test.cjs
const assert = require("node:assert/strict");
const id = "shift-your-evening";
const meeting = { id, published: true, notifyEnabled: true, lastNotifiedOn: null };
const attempts = [];
let fail = false;
function stub(name, exports) {
  const filename = require.resolve("../src/lib/" + name + ".ts");
  require.cache[filename] = { filename, loaded: true, exports };
}
stub("use-database", { useDatabase: () => true });
stub("db", { prisma: { meeting: { updateMany: async ({ where, data }) => {
  if (!Object.entries(where).every(([key, value]) => meeting[key] === value)) return { count: 0 };
  Object.assign(meeting, data);
  return { count: 1 };
} } } });
stub("meeting-server", {
  getMeetings: async () => [{ ...meeting }],
  updateMeeting: async (_, patch) => Object.assign(meeting, patch),
});
stub("native-push-server", {
  isAndroidNativePushConfigured: () => false,
  isIosNativePushConfigured: () => false,
});
stub("push-server", {
  getNativePushTokens: async () => [],
  getPushSubscriptions: async () => [],
  shouldMarkScheduledPushComplete: result => result.sent === 1,
  notifyScheduledMeeting: async ({ deviceScope }) => {
    attempts.push(deviceScope);
    return { sent: fail ? 0 : 1, configured: true, failedUsers: Number(fail),
      skippedPrefUsers: 0, skippedNoDeviceUsers: 0, skipped: 0 };
  },
});
const { processScheduledMeetingReminders: tick } = require("../src/lib/morning-prayer-notify-server.ts");
(async () => {
  for (const day of [16, 17, 18]) {
    const at = minute => new Date(Date.UTC(2026, 11, day, 2, minute));
    assert.equal((await tick(at(57))).sent, 0);
    fail = day === 18;
    const results = await Promise.all([tick(at(58)), tick(at(58))]);
    assert.equal(results[0].sent + results[1].sent, fail ? 0 : 1);
    fail = false;
    assert.equal((await tick(at(59))).sent, day === 18 ? 1 : 0);
    assert.equal((await tick(at(60))).sent, 0);
  }
  assert.deepEqual(attempts, [15, 16, 17, 17].map(day => id + ":2026-12-" + day));
  console.log("Concurrent cron, failed dispatch retry and cutoff passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
