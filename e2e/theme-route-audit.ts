import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Browser, Page } from "@playwright/test";
import { THEME_QA_LEADER } from "../scripts/e2e-theme-qa-setup";
import type { ThemeRoute } from "../scripts/theme-qa/inventory";

export type Probe = {
  width: number;
  height: number;
  theme: "light" | "dark";
  scale: "comfortable" | "extraLarge";
  orientation: "portrait" | "landscape";
};

export type ProbeOutcome = "passed" | "failed" | "timed_out";

export type RouteAudit = {
  suite: string;
  visitPath: string;
  route: string;
  status: "passed" | "failed" | "timed_out";
  problems: string[];
  durationMs: number;
};

function artifactDir() {
  const folder = process.env.THEME_QA_DEVICE === "1" ? "devices" : "routes";
  return path.join(process.cwd(), "test-results", "theme-qa", folder);
}
const PROBE_MS = 60_000;

function dedupeProbes(probes: Probe[]) {
  const seen = new Set<string>();
  return probes.filter((probe) => {
    const key = `${probe.width}x${probe.height}:${probe.theme}:${probe.scale}:${probe.orientation}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function probesFor(route: ThemeRoute): Probe[] {
  if (process.env.THEME_QA_DEVICE === "1") {
    return [
      { width: 390, height: 844, theme: "light", scale: "comfortable", orientation: "portrait" },
      { width: 360, height: 800, theme: "dark", scale: "comfortable", orientation: "portrait" },
      { width: 768, height: 1024, theme: "light", scale: "extraLarge", orientation: "portrait" },
    ];
  }
  const probes: Probe[] = [
    { width: 390, height: 844, theme: "dark", scale: "extraLarge", orientation: "portrait" },
    { width: 1280, height: 800, theme: "light", scale: "comfortable", orientation: "landscape" },
  ];
  if (route.representative || process.env.THEME_QA_FULL === "1") {
    probes.push(
      { width: 320, height: 568, theme: "light", scale: "comfortable", orientation: "portrait" },
      { width: 768, height: 1024, theme: "light", scale: "comfortable", orientation: "portrait" },
      { width: 844, height: 390, theme: "dark", scale: "extraLarge", orientation: "landscape" },
    );
  }
  if (process.env.THEME_QA_FULL === "1") {
    probes.push(
      { width: 375, height: 812, theme: "dark", scale: "comfortable", orientation: "portrait" },
      { width: 430, height: 932, theme: "light", scale: "extraLarge", orientation: "portrait" },
      { width: 1024, height: 768, theme: "dark", scale: "extraLarge", orientation: "landscape" },
    );
  }
  return dedupeProbes(probes);
}

function dedicatedNav(pathName: string) {
  if (pathName === "/finance" || pathName.startsWith("/finance/")) return ".fin-dock, .fin-side";
  if (pathName.startsWith("/admin/communications")) return ".comm-dock, .comm-side";
  if (pathName.startsWith("/kids-ministry")) return ".kids-dock";
  return null;
}

function hidesChurchDock(pathName: string) {
  return (
    pathName === "/kids-guest" ||
    pathName.startsWith("/kids-guest/") ||
    pathName === "/kids-pickup" ||
    pathName.startsWith("/kids-pickup/") ||
    pathName === "/kids-parent-alerts" ||
    pathName.startsWith("/kids-parent-alerts/")
  );
}

function expectNav(route: ThemeRoute, probe: Probe) {
  if (probe.width >= 1024) return false;
  const pathName = route.visitPath.split("?")[0];
  if (pathName.startsWith("/church-site")) return false;
  if (hidesChurchDock(pathName)) return false;
  if (dedicatedNav(pathName)) return false;
  if (pathName === "/privacy" || pathName === "/terms" || pathName === "/sms-consent") return false;
  return true;
}

async function signIn(page: Page) {
  let last = "synthetic sign-in failed";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await page.request.post("/api/auth", {
        data: { action: "signin", email: THEME_QA_LEADER.email, password: THEME_QA_LEADER.password },
      });
      if (response.ok()) return;
      last = `synthetic sign-in failed (${response.status()})`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await page.waitForTimeout(400 * (attempt + 1));
  }
  throw new Error(last);
}

async function measure(page: Page) {
  return page.evaluate(() => {
    function channel(value: string) {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(",").map((part) => Number.parseFloat(part.trim()));
      if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) return null;
      const alpha = parts.length > 3 ? parts[3] : 1;
      if (alpha < 0.95) return null;
      return parts.slice(0, 3);
    }
    function linear(value: number) {
      const channelValue = value / 255;
      return channelValue <= 0.03928 ? channelValue / 12.92 : ((channelValue + 0.055) / 1.055) ** 2.4;
    }
    function luminance(rgb: number[]) {
      return 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
    }
    function ratio(foreground: number[], background: number[]) {
      return (Math.max(luminance(foreground), luminance(background)) + 0.05) / (Math.min(luminance(foreground), luminance(background)) + 0.05);
    }
    function solidBackground(start: Element | null) {
      let node = start;
      while (node) {
        const style = getComputedStyle(node);
        if (style.backgroundImage && style.backgroundImage !== "none") return null;
        const color = channel(style.backgroundColor);
        if (color) return color;
        node = node.parentElement;
      }
      return channel(getComputedStyle(document.body).backgroundColor);
    }
    const doc = document.documentElement;
    if (!doc || !document.body) return null;
    const portalText = [...document.querySelectorAll("nextjs-portal")]
      .map((node) => (node as HTMLElement & { shadowRoot?: ShadowRoot | null }).shadowRoot?.textContent || "")
      .join("\n");
    const pageText = `${document.body.innerText || ""}\n${portalText}`;
    const nav = document.querySelector("nav.app-mobile-bottom-nav");
    let navState: "absent" | "visible" | "hidden" = "absent";
    let navContrast: number | null = null;
    if (nav) {
      const box = nav.getBoundingClientRect();
      const style = getComputedStyle(nav);
      const visible =
        box.height > 8 &&
        box.bottom > 0 &&
        box.top < window.innerHeight &&
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        Number.parseFloat(style.opacity) > 0.9;
      navState = visible ? "visible" : "hidden";
      if (visible) {
        const label = nav.querySelector(".mobile-nav-label");
        const foreground = label ? channel(getComputedStyle(label).color) : null;
        const background = label ? solidBackground(label) : null;
        if (foreground && background) navContrast = ratio(foreground, background);
      }
    }
    const heading = [...document.querySelectorAll("h1")].find((node) => {
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && box.width > 0 && box.height > 0;
    });
    let headingContrast: number | null = null;
    if (heading) {
      const section = heading.closest("section, header, article") ?? heading.parentElement;
      const media = Boolean(section?.querySelector("img, video, canvas"));
      const painted = section ? getComputedStyle(section).backgroundImage : "none";
      if (!media && (!painted || painted === "none")) {
        const foreground = channel(getComputedStyle(heading).color);
        const background = solidBackground(heading);
        if (foreground && background) headingContrast = ratio(foreground, background);
      }
    }
    const field = document.querySelector("main input, main select, main textarea");
    const fieldBox = field?.getBoundingClientRect();
    let overflowTarget = "";
    if (doc.scrollWidth - doc.clientWidth > 16) {
      for (const node of document.body.querySelectorAll("*")) {
        const box = node.getBoundingClientRect();
        if (box.width < 1 || box.height < 1) continue;
        if (box.right <= window.innerWidth + 16) continue;
        const el = node as HTMLElement;
        const className = typeof el.className === "string" ? el.className : "";
        overflowTarget = `${el.tagName.toLowerCase()}${className ? `.${className.split(/\s+/).slice(0, 3).join(".")}` : ""}`;
        break;
      }
    }
    return {
      overflow: doc.scrollWidth - doc.clientWidth,
      overflowTarget,
      databaseUnavailable: /DATABASE_URL is required/i.test(pageText),
      navState,
      navContrast,
      headingContrast,
      dark: doc.classList.contains("dark"),
      fieldOverflow: Boolean(fieldBox && fieldBox.width > window.innerWidth + 1),
      crashed: /application error|unhandled runtime error/i.test(pageText),
    };
  });
}

async function withTimeout<T>(work: Promise<T>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error("probe timed out")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function slug(visitPath: string) {
  return visitPath.replace(/[^\w]+/g, "_").replace(/^_|_$/g, "") || "home";
}

export function writeRouteAudit(result: RouteAudit) {
  const dir = artifactDir();
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${slug(result.visitPath)}.json`), JSON.stringify(result));
}

function probeRetryable(problem: string) {
  return /did not load|could not be measured|Execution context was destroyed|ECONNRESET|ECONNREFUSED|timed out|Timeout|Test ended|Protocol error|Target closed|browser has been closed/i.test(
    problem,
  );
}

export async function auditThemeRoute(browser: Browser, route: ThemeRoute): Promise<RouteAudit> {
  const started = Date.now();
  const problems: string[] = [];
  let timedOut = false;
  const probes = probesFor(route);
  const themes = [...new Set(probes.map((probe) => `${probe.theme}:${probe.scale}`))];
  try {
    for (const key of themes) {
      const [theme, scale] = key.split(":") as [Probe["theme"], Probe["scale"]];
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.addInitScript(
        ({ nextTheme, nextScale }) => {
          try {
            localStorage.setItem("shanah-app-theme", nextTheme);
            localStorage.setItem("shanah-text-scale", nextScale);
          } catch {
            /* A redirect hop can deny storage. The next document applies the theme. */
          }
        },
        { nextTheme: theme, nextScale: scale },
      );
      let page = await context.newPage();
      if (route.auth === "leader") await signIn(page);
      for (const probe of probes.filter((item) => item.theme === theme && item.scale === scale)) {
        const where = `${route.visitPath} ${probe.width}x${probe.height} ${probe.orientation} ${theme} ${scale}`;
        for (let attempt = 1; attempt <= 2; attempt += 1) {
          const before = problems.length;
          try {
            await withTimeout(runProbe(page, route, probe, theme, where, problems), PROBE_MS);
          } catch (error) {
            const message = (error instanceof Error ? error.message : String(error)).split("\n")[0].slice(0, 220);
            if (/timed out|Timeout/i.test(message)) {
              timedOut = true;
              problems.push(`${where} timed out`);
            } else {
              problems.push(`${where} ${message}`);
            }
          }
          const added = problems.slice(before);
          const retry =
            added.length > 0 &&
            added.every((problem) => probeRetryable(problem) || /navigation is (absent|hidden)/.test(problem)) &&
            attempt < 2;
          if (!retry) break;
          problems.splice(before);
          timedOut = false;
          await page.close().catch(() => undefined);
          page = await context.newPage();
          if (route.auth === "leader") await signIn(page).catch(() => undefined);
          await page.waitForTimeout(500);
        }
      }
      await context.close();
    }
  } catch (error) {
    problems.push(`${route.visitPath} ${(error instanceof Error ? error.message : String(error)).split("\n")[0].slice(0, 220)}`);
  }
  const infrastructure = problems.length > 0 && problems.every(probeRetryable);
  const status: RouteAudit["status"] = timedOut || infrastructure ? "timed_out" : problems.length ? "failed" : "passed";
  return { suite: route.suite, visitPath: route.visitPath, route: route.route, status, problems, durationMs: Date.now() - started };
}

async function runProbe(page: Page, route: ThemeRoute, probe: Probe, theme: Probe["theme"], where: string, problems: string[]) {
  await page.setViewportSize({ width: probe.width, height: probe.height });
  let response = await page.goto(route.visitPath, { waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => null);
  if (route.auth === "leader" && /\/sign-in(?:[?#]|$)/.test(page.url())) {
    await signIn(page).catch(() => undefined);
    response = await page.goto(route.visitPath, { waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => null);
  }
  if (!response) {
    problems.push(`${where} did not load`);
    return;
  }
  if (expectNav(route, probe)) {
    await page.locator("nav.app-mobile-bottom-nav").waitFor({ state: "visible", timeout: 20_000 }).catch(() => undefined);
  } else {
    await page.locator("h1, main").first().waitFor({ state: "visible", timeout: 4_000 }).catch(() => undefined);
  }
  await page.evaluate(() => {
    document.querySelectorAll("nextjs-portal").forEach((node) => node.remove());
  }).catch(() => undefined);
  let result = await measure(page);
  if (!result) {
    await page.waitForTimeout(800);
    result = await measure(page);
  }
  if (!result) {
    problems.push(`${where} could not be measured`);
    return;
  }
  const paperPage = ["/privacy", "/terms", "/sms-consent"].includes(route.visitPath.split("?")[0]);
  if (result.databaseUnavailable) problems.push(`${where} still requires DATABASE_URL`);
  if (result.crashed) problems.push(`${where} crashed`);
  if (result.overflow > 16) {
    problems.push(`${where} horizontal overflow ${result.overflow}px${result.overflowTarget ? ` (${result.overflowTarget})` : ""}`);
  }
  if (result.fieldOverflow) problems.push(`${where} form field wider than the screen`);
  if (paperPage && result.dark) problems.push(`${where} legal page left the paper background`);
  if (!paperPage && theme === "dark" && !result.dark) problems.push(`${where} lost the dark theme`);
  if (!paperPage && theme === "light" && result.dark) problems.push(`${where} stayed on the dark theme`);
  const immersive = await page.evaluate(() => document.body?.dataset.messagesImmersive === "true").catch(() => false);
  if (expectNav(route, probe) && result.navState !== "visible" && !immersive) {
    problems.push(`${where} navigation is ${result.navState}`);
  }
  const workspaceNav = dedicatedNav(route.visitPath.split("?")[0]);
  if (workspaceNav && probe.width < 1024) {
    await page.locator(workspaceNav).first().waitFor({ state: "visible", timeout: 8_000 }).catch(() => undefined);
    const workspaceVisible = await page.locator(workspaceNav).evaluateAll((nodes) =>
      nodes.some((node) => {
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return box.height > 8 && box.width > 8 && style.display !== "none" && style.visibility !== "hidden";
      }),
    );
    if (!workspaceVisible) problems.push(`${where} workspace navigation is hidden`);
  }
  if (result.navState === "visible" && result.navContrast !== null && result.navContrast < 4.5) {
    problems.push(`${where} navigation contrast ${result.navContrast.toFixed(2)}`);
  }
  if (result.headingContrast !== null && result.headingContrast < 3) {
    problems.push(`${where} heading contrast ${result.headingContrast.toFixed(2)}`);
  }
}
