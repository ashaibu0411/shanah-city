import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.resolve("docs/digital-experience-2027");
const shotRoot = path.join(root, "screenshots");
mkdirSync(shotRoot, { recursive: true });

const sitemap = readFileSync(process.env.TEMP + "/lc-pages.xml", "utf8");
const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);

const deep = new Set([
  "https://lifechange.org/",
  "https://lifechange.org/about/",
  "https://lifechange.org/our-pastors/",
  "https://lifechange.org/our-beliefs/",
  "https://lifechange.org/locations/",
  "https://lifechange.org/gwinnett/",
  "https://lifechange.org/events/",
  "https://lifechange.org/giving/",
  "https://lifechange.org/plan-a-visit/",
  "https://lifechange.org/connect/",
  "https://lifechange.org/contact/",
  "https://lifechange.org/miracle-wall/",
  "https://lifechange.org/change-kidz/",
  "https://lifechange.org/mademen/",
  "https://lifechange.org/change-groups/",
  "https://lifechange.org/recent-sermons/",
  "https://lifechange.org/christmas-at-change/",
  "https://lifechange.org/emmanuel/",
  "https://lifechange.org/dream-team/",
  "https://lifechange.org/nextgen/",
]);

const widths = [390, 768, 1024, 1440, 1920];
const shanah = [
  "https://shanahcity.org/",
  "https://shanahcity.org/about",
  "https://shanahcity.org/visit",
  "https://shanahcity.org/ministries",
  "https://shanahcity.org/events",
  "https://shanahcity.org/giving",
  "https://shanahcity.org/watch",
  "https://shanahcity.org/messages",
  "https://shanahcity.org/contact",
  "https://shanahcity.org/app",
  "https://shanahcity.org/miracle-wall",
  "https://shanah-city.vercel.app/",
  "https://shanah-city.vercel.app/devotions",
  "https://shanah-city.vercel.app/sign-in",
];

function slug(url) {
  const parsed = new URL(url);
  const name = parsed.pathname.replace(/\/+$/, "").split("/").filter(Boolean).join("__") || "home";
  return `${parsed.hostname.replace(/\./g, "-")}__${name}`.slice(0, 120);
}

async function measure(page) {
  return page.evaluate(() => {
    const styleOf = (el) => {
      const s = getComputedStyle(el);
      return {
        family: s.fontFamily,
        size: s.fontSize,
        weight: s.fontWeight,
        style: s.fontStyle,
        line: s.lineHeight,
        spacing: s.letterSpacing,
        transform: s.textTransform,
        color: s.color,
        bg: s.backgroundColor,
        radius: s.borderRadius,
        shadow: s.boxShadow,
        pad: s.padding,
        width: s.width,
        height: s.height,
      };
    };
    const text = (el) => (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 140);
    const headings = ["h1", "h2", "h3", "h4", "h5", "h6"].map((tag) => {
      const el = document.querySelector(tag);
      return el ? { tag, text: text(el), ...styleOf(el) } : null;
    }).filter(Boolean);
    const buttons = [...document.querySelectorAll("a, button")].filter((el) => {
      const s = getComputedStyle(el);
      const bg = s.backgroundColor;
      return bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent" && el.getBoundingClientRect().width > 40;
    }).slice(0, 8).map((el) => ({ text: text(el), href: el.href || "", ...styleOf(el) }));
    const colors = new Map();
    const families = new Map();
    for (const el of [...document.querySelectorAll("h1,h2,h3,h4,p,a,button,li,span")].slice(0, 500)) {
      const s = getComputedStyle(el);
      colors.set(s.color, (colors.get(s.color) || 0) + 1);
      if (s.backgroundColor !== "rgba(0, 0, 0, 0)") colors.set(s.backgroundColor, (colors.get(s.backgroundColor) || 0) + 1);
      const key = `${s.fontFamily}|${s.fontSize}|${s.fontWeight}|${s.letterSpacing}|${s.lineHeight}|${s.textTransform}`;
      families.set(key, (families.get(key) || 0) + 1);
    }
    const faces = [];
    for (const sheet of [...document.styleSheets]) {
      let rules;
      try { rules = [...sheet.cssRules]; } catch { continue; }
      for (const rule of rules) {
        if (rule.type === CSSRule.FONT_FACE_RULE) {
          faces.push({ family: rule.style.getPropertyValue("font-family"), weight: rule.style.getPropertyValue("font-weight"), src: (rule.style.getPropertyValue("src") || "").slice(0, 240) });
        }
      }
    }
    const animations = [];
    for (const sheet of [...document.styleSheets]) {
      let rules;
      try { rules = [...sheet.cssRules]; } catch { continue; }
      for (const rule of rules) {
        const name = rule.style?.animationName;
        if (name && name !== "none") {
          animations.push({
            name,
            duration: rule.style.animationDuration,
            easing: rule.style.animationTimingFunction,
            selector: (rule.selectorText || "").slice(0, 120),
          });
        }
      }
    }
    const sticky = [...document.querySelectorAll("body *")].filter((el) => {
      const pos = getComputedStyle(el).position;
      return pos === "sticky" || pos === "fixed";
    }).slice(0, 12).map((el) => ({
      tag: el.tagName,
      className: String(el.className).slice(0, 80),
      position: getComputedStyle(el).position,
      top: getComputedStyle(el).top,
    }));
    const images = [...document.querySelectorAll("img")].slice(0, 12).map((img) => ({
      alt: img.alt,
      w: img.clientWidth,
      h: img.clientHeight,
      natural: `${img.naturalWidth}x${img.naturalHeight}`,
      fit: getComputedStyle(img).objectFit,
    }));
    const nav = [...document.querySelectorAll("nav a, header a")].slice(0, 30).map((el) => ({ text: text(el), href: el.getAttribute("href") }));
    const forms = [...document.querySelectorAll("form")].slice(0, 4).map((form) => ({
      action: form.getAttribute("action"),
      fields: [...form.querySelectorAll("input, textarea, select")].map((field) => field.getAttribute("name") || field.getAttribute("type") || field.tagName).slice(0, 12),
    }));
    return {
      title: document.title,
      h1: headings.find((item) => item.tag === "h1")?.text || "",
      headings,
      buttons,
      colors: [...colors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18),
      families: [...families.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16),
      faces: faces.slice(0, 30),
      animations: animations.slice(0, 24),
      sticky,
      images,
      nav,
      forms,
      videos: document.querySelectorAll("video").length,
      iframes: [...document.querySelectorAll("iframe")].map((frame) => frame.src).slice(0, 6),
      carousels: {
        swiper: document.querySelectorAll(".swiper").length,
        slick: document.querySelectorAll(".slick-slider").length,
        tabs: document.querySelectorAll("[role=tab]").length,
      },
      running: document.getAnimations().slice(0, 12).map((item) => ({
        name: item.animationName,
        duration: item.effect?.getComputedTiming?.().duration,
        easing: item.effect?.getComputedTiming?.().easing,
      })),
    };
  });
}

async function shoot(page, url, width, dir) {
  const file = path.join(dir, `${slug(url)}-${width}.jpg`);
  await page.screenshot({ path: file, fullPage: true, type: "jpeg", quality: 58 });
  return path.relative(root, file).replaceAll("\\", "/");
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.setDefaultNavigationTimeout(45000);

const inventory = [];
const measured = [];

async function visit(url) {
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  return response?.status() ?? 0;
}

console.log(`pages ${pages.length}`);
for (const url of pages) {
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const status = await visit(url);
    const data = status < 400 ? await measure(page) : null;
    const shots = [];
    if (status < 400) shots.push(await shoot(page, url, 1440, shotRoot));
    const widthsForPage = deep.has(url) ? widths.filter((width) => width !== 1440) : [390];
    for (const width of widthsForPage) {
      await page.setViewportSize({ width, height: width < 800 ? 844 : 1000 });
      await page.waitForTimeout(400);
      shots.push(await shoot(page, url, width, shotRoot));
    }
    if (url === "https://lifechange.org/" && data) {
      await page.setViewportSize({ width: 1440, height: 900 });
      const connect = page.getByText("Connect", { exact: true }).first();
      if (await connect.count()) {
        await connect.hover();
        await page.waitForTimeout(400);
        const menu = path.join(shotRoot, "lifechange-nav-connect-1440.jpg");
        await page.screenshot({ path: menu, type: "jpeg", quality: 60 });
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await visit(url);
      const burger = page.locator("button, .hamburger, .menu-toggle, .oceanwp-mobile-menu-icon, .mobile-menu").first();
      if (await burger.count()) {
        await burger.click({ timeout: 3000 }).catch(() => undefined);
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(shotRoot, "lifechange-nav-mobile-390.jpg"), type: "jpeg", quality: 60 });
      }
    }
    inventory.push({ url, status, title: data?.title || "", h1: data?.h1 || "", shots });
    if (data && (deep.has(url) || measured.length < 4)) measured.push({ url, ...data });
    console.log(status, url);
  } catch (error) {
    inventory.push({ url, status: 0, error: String(error).slice(0, 180), shots: [] });
    console.log("fail", url);
  }
}

const shanahMeasured = [];
for (const url of shanah) {
  try {
    const useWidths = url === "https://shanahcity.org/" ? widths : [390, 1440];
    const shots = [];
    let data = null;
    for (const width of useWidths) {
      await page.setViewportSize({ width, height: width < 800 ? 844 : 1000 });
      const status = await visit(url);
      if (width === 1440 || width === useWidths[0]) data = { status, ...(await measure(page)) };
      shots.push(await shoot(page, url, width, shotRoot));
    }
    shanahMeasured.push({ url, shots, ...data });
    console.log("shanah", url);
  } catch (error) {
    shanahMeasured.push({ url, error: String(error).slice(0, 180) });
    console.log("shanah fail", url);
  }
}

writeFileSync(path.join(root, "inventory.json"), JSON.stringify({ capturedAt: new Date().toISOString(), inventory, measured, shanahMeasured }, null, 2));
await browser.close();
console.log("audit capture done", inventory.length);
