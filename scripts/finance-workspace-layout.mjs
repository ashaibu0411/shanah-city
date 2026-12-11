import { chromium, webkit } from "playwright";

const base = process.env.FINANCE_LAYOUT_URL || "http://127.0.0.1:3111";
const pages = ["/finance/reports?sample=1", "/finance/donors?sample=1", "/finance/statements?sample=1"];
const viewports = [
  { name: "phone", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 800 },
];
const themes = ["light", "dark"];
const scales = ["comfortable", "extraLarge"];

const failures = [];

for (const browserType of [chromium, webkit]) {
  const browser = await browserType.launch();
  for (const viewport of viewports) {
    for (const theme of themes) {
      for (const scale of scales) {
        const page = await browser.newPage({ viewport, colorScheme: theme });
        await page.addInitScript((value) => {
          window.localStorage.setItem("shanah-text-scale", value);
        }, scale);
        for (const path of pages) {
          const label = `${browserType.name()} ${viewport.name} ${theme} ${scale} ${path}`;
          try {
            await page.goto(`${base}${path}`, { waitUntil: "networkidle", timeout: 45000 });
            await page.waitForSelector(".finance-shell", { timeout: 20000 });
            if (scale === "extraLarge") {
              await page.evaluate(() => {
                document.documentElement.style.setProperty("--reading-scale", "1.25");
                document.body.dataset.textScale = "extraLarge";
              });
            }
            const result = await page.evaluate(() => {
              const shell = document.querySelector(".finance-shell");
              const scores = [...document.querySelectorAll(".fin-score")].map((node) => {
                const box = node.getBoundingClientRect();
                return { box, text: node.innerText.replace(/\s+/g, " ").slice(0, 80) };
              });
              const pairs = [];
              for (let i = 0; i < scores.length; i += 1) {
                for (let j = i + 1; j < scores.length; j += 1) {
                  const a = scores[i].box;
                  const b = scores[j].box;
                  const hit = a.right > b.left + 2 && b.right > a.left + 2 && a.bottom > b.top + 2 && b.bottom > a.top + 2;
                  if (hit) pairs.push(`${scores[i].text} | ${scores[j].text}`);
                }
              }
              const dock = document.querySelector(".fin-dock");
              const dockBox = dock && getComputedStyle(dock).display !== "none" ? dock.getBoundingClientRect() : null;
              const obscured = [];
              if (dockBox) {
                for (const node of document.querySelectorAll(".fin-scroll .fin-panel, .fin-scroll .fin-donor-row, .fin-scroll button")) {
                  const box = node.getBoundingClientRect();
                  if (box.height < 8 || box.bottom <= 0 || box.top >= window.innerHeight) continue;
                  const visibleBottom = Math.min(box.bottom, dockBox.top);
                  if (box.top < dockBox.top && visibleBottom - box.top < 8) obscured.push(node.innerText.replace(/\s+/g, " ").slice(0, 60));
                }
              }
              return {
                overflow: shell ? shell.scrollWidth - shell.clientWidth : document.documentElement.scrollWidth - document.documentElement.clientWidth,
                pairs,
                obscured: obscured.slice(0, 3),
                donors: document.querySelectorAll(".fin-donor-row").length,
              };
            });
            if (result.overflow > 4) failures.push(`${label} overflow ${result.overflow}`);
            if (result.pairs.length) failures.push(`${label} overlap ${result.pairs[0]}`);
            if (path.includes("donors") && result.donors < 2) failures.push(`${label} donors ${result.donors}`);
          } catch (error) {
            failures.push(`${label} ${error instanceof Error ? error.message : String(error)}`);
          }
        }
        await page.close();
      }
    }
  }
  await browser.close();
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("finance-workspace-layout OK");
