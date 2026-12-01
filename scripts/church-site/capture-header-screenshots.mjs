/**
 * Captures church-site header screenshots (default + optional dark variant).
 * Usage: npm run dev (port 3000) then node scripts/church-site/capture-header-screenshots.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import puppeteer from "puppeteer";

const baseUrl = process.env.CHURCH_SITE_URL ?? "http://127.0.0.1:3000";
const outDir = join(process.cwd(), "docs/church-site/screenshots");

const viewports = [
  { name: "desktop", width: 1280, height: 720 },
  { name: "mobile", width: 390, height: 844 },
];

async function capture(page, name, path) {
  await page.goto(`${baseUrl}${path}`, { waitUntil: "networkidle2", timeout: 60_000 });
  await page.waitForSelector(".church-header", { timeout: 15_000 });
  const header = await page.$(".church-header");
  if (!header) throw new Error("Missing .church-header");
  const buffer = await header.screenshot({ type: "png" });
  const file = join(outDir, name);
  await writeFile(file, buffer);
  console.log("Wrote", file);
}

const browser = await puppeteer.launch({ headless: true });
try {
  await mkdir(outDir, { recursive: true });
  const page = await browser.newPage();
  for (const vp of viewports) {
    await page.setViewport(vp);
    await capture(page, `header-default-${vp.name}.png`, "/church-site");
  }
} finally {
  await browser.close();
}