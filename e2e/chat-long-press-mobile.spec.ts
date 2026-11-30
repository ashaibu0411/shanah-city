import { test, expect, devices } from "@playwright/test";

test.use({
  ...devices["iPhone 13"],
  hasTouch: true,
});

test.describe("Chat message long-press (mobile touch)", () => {

  test("long-press opens actions; short tap on text does not", async ({ page }) => {
    await page.goto("/messages");
    const bubble = page.locator("[data-chat-bubble-surface]").first();
    await bubble.waitFor({ state: "visible", timeout: 60_000 }).catch(() => undefined);
    if ((await bubble.count()) === 0) {
      test.skip(true, "No chat messages in seed data for this environment.");
    }

    const box = await bubble.boundingBox();
    if (!box) throw new Error("No bubble box");

    const cx = box.x + box.width / 2;
    const cy = box.y + Math.min(box.height * 0.4, box.height - 8);

    await page.touchscreen.tap(cx, cy);
    await expect(page.getByRole("dialog", { name: "Message actions" })).toHaveCount(0);

    await page.evaluate(
      async ({ x, y }) => {
        const target = document.elementFromPoint(x, y)?.closest("[data-chat-bubble-surface]");
        if (!target) throw new Error("No bubble surface");
        const down = new PointerEvent("pointerdown", {
          bubbles: true,
          clientX: x,
          clientY: y,
          pointerId: 1,
          pointerType: "touch",
          isPrimary: true,
        });
        target.dispatchEvent(down);
        await new Promise((resolve) => setTimeout(resolve, 520));
        const up = new PointerEvent("pointerup", {
          bubbles: true,
          clientX: x,
          clientY: y,
          pointerId: 1,
          pointerType: "touch",
          isPrimary: true,
        });
        target.dispatchEvent(up);
      },
      { x: cx, y: cy },
    );

    await expect(page.getByRole("dialog", { name: "Message actions" })).toBeVisible({ timeout: 5_000 });
  });

  test("three-dot menu opens message actions", async ({ page }) => {
    await page.goto("/messages");
    const menu = page.locator("[data-chat-message-actions-trigger]").first();
    await menu.waitFor({ state: "visible", timeout: 60_000 }).catch(() => undefined);
    if ((await menu.count()) === 0) {
      test.skip(true, "No message action menu in this environment.");
    }
    await menu.click();
    await expect(page.getByRole("dialog", { name: "Message actions" })).toBeVisible();
  });
});