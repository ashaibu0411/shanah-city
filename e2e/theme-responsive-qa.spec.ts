import { isPublicChurchDiscoveryEvent } from "../src/lib/public-church-events";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { auditThemeRoute, probesFor, writeRouteAudit } from "./theme-route-audit";
import { E2E_DATA, E2E_USERS } from "./helpers/e2e-isolated-data";
import { THEME_QA_LEADER, THEME_QA_FINANCE_ADMIN, THEME_QA_FINANCE_GUIDE_COUNTER, THEME_QA_WORKSPACE_LEADER } from "../scripts/e2e-theme-qa-setup";
import { visitableThemeRoutes } from "../scripts/theme-qa/inventory";
import { outstandingVisitPaths } from "../scripts/theme-qa/fixtures";

const ARTIFACTS = path.join(process.cwd(), "test-results", "theme-qa");
const scope =
  process.env.THEME_QA_SCOPE === "critical"
    ? "critical"
    : process.env.THEME_QA_SCOPE === "outstanding"
      ? "outstanding"
      : "full";
const outstanding = scope === "outstanding" ? new Set(outstandingVisitPaths()) : null;

function uniqueVisits() {
  const map = new Map<string, ReturnType<typeof visitableThemeRoutes>[number]>();
  for (const route of visitableThemeRoutes()) {
    if (scope === "critical" && !route.critical) continue;
    if (outstanding && !outstanding.has(route.visitPath)) continue;
    if (!map.has(route.visitPath)) map.set(route.visitPath, route);
  }
  return [...map.values()];
}

const bySuite = new Map<string, ReturnType<typeof uniqueVisits>>();
for (const route of uniqueVisits()) {
  const list = bySuite.get(route.suite) ?? [];
  list.push(route);
  bySuite.set(route.suite, list);
}

for (const [suite, routes] of bySuite) {
  test.describe(suite, () => {
    for (const route of routes) {
      test(route.visitPath, async ({ browser }) => {
        test.setTimeout(Math.max(120_000, probesFor(route).length * 130_000));
        const result = await auditThemeRoute(browser, route);
        writeRouteAudit(result);
        const visual = result.status === "failed" ? result.problems : [];
        expect(visual, result.problems.join("\n")).toEqual([]);
      });
    }
  });
}

test("Leader reports exclude Covenant Partners and ZNCF and archive the 2026 trial", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Isolated synthetic leader reporting fixtures only");
  test.setTimeout(300_000);
  const groupsPath=path.join(E2E_DATA,"groups.json");
  const reportsPath=path.join(E2E_DATA,"ministry-leader-reports.json");
  const originalGroups=readFileSync(groupsPath);
  const originalReports=existsSync(reportsPath)?readFileSync(reportsPath):null;
  const groups=JSON.parse(originalGroups.toString("utf8")) as Array<{id:string;name:string;memberIds:string[];adminIds:string[]}>;
  const men=groups.find(g=>g.id==="group-men-legacy");
  if(!men)throw new Error("Missing synthetic Men of Legacy group");
  const lead=THEME_QA_WORKSPACE_LEADER;
  const exclusions=[{id:"group-covenant-partners",name:"Covenant Partners"},{id:"group-team-zncf",name:"Team ZNCF"},{id:"synthetic-report-zncf",name:"ZNCF"}];
  for(const {id,name} of exclusions){
    let group=groups.find(g=>g.id===id);
    if(!group){group={...men,id,name,memberIds:[],adminIds:[]};groups.push(group);}
    group.memberIds=[...new Set([...group.memberIds,lead.id])];
    group.adminIds=[...new Set([...group.adminIds,lead.id])];
  }
  const month="2027-01", archiveMonth="2026-11", now="2027-01-31T19:00:00.000Z";
  const reports=[...exclusions,{id:men.id,name:men.name}].flatMap(g=>[month,archiveMonth].map(reportMonth=>({id:"synthetic-report-"+reportMonth+"-"+g.id,reportMonth,groupId:g.id,groupName:g.name,templateKey:"default",responses:{},status:"submitted",createdBy:lead.id,createdByName:"Synthetic Leader",submittedAt:now,createdAt:now,updatedAt:now})));
  const leader=await browser.newContext(), pastor=await browser.newContext({viewport:{width:390,height:844}});
  const headers={"x-forwarded-for":"192.0.2."+String(90+test.info().retry)};
  try{
    writeFileSync(groupsPath,JSON.stringify(groups,null,2));
    writeFileSync(reportsPath,JSON.stringify(reports,null,2));
    const before=readFileSync(reportsPath);
    expect((await leader.request.get("/api/ministry-reports?reportMonth="+archiveMonth+"&groupId="+men.id+"&archive=1")).status()).toBe(401);
    expect((await leader.request.post("/api/auth",{headers,data:{action:"signin",email:lead.email,password:lead.password}})).ok()).toBeTruthy();
    const historical=await leader.request.get("/api/ministry-reports?reportMonth="+archiveMonth);
    expect(historical.ok()).toBeTruthy();
    expect((await historical.json()).reports).toEqual([]);
    const archiveDenied=await leader.request.get("/api/ministry-reports?reportMonth="+archiveMonth+"&groupId="+men.id+"&archive=1");
    expect(archiveDenied.ok()).toBeTruthy();
    expect((await archiveDenied.json()).report).toBeNull();
    for(const action of ["save","submit"]){
      const blocked=await leader.request.post("/api/ministry-reports",{data:{action,reportMonth:archiveMonth,groupId:men.id,responses:{}}});
      expect(blocked.status()).toBe(400);
      expect((await blocked.json()).error).toContain("archived");
    }
    const visible=await leader.request.get("/api/ministry-reports?reportMonth="+month);
    expect(visible.ok()).toBeTruthy();
    const data=await visible.json();
    expect(data.leaderGroups.some((g:{id:string})=>g.id===men.id)).toBeTruthy();
    for(const g of exclusions){
      expect(data.leaderGroups.some((row:{id:string})=>row.id===g.id)).toBe(false);
      expect(data.primaryLeaderGroups.some((row:{id:string})=>row.id===g.id)).toBe(false);
      expect(data.reports.some((row:{groupId:string})=>row.groupId===g.id)).toBe(false);
      const denied=await leader.request.post("/api/ministry-reports",{data:{action:"save",reportMonth:month,groupId:g.id,responses:{}}});
      expect(denied.status()).toBe(400);
      expect((await denied.json()).error).toContain("Only ministry leaders can submit reports for their team.");
    }
    expect((await pastor.request.post("/api/auth",{headers,data:{action:"signin",email:THEME_QA_LEADER.email,password:THEME_QA_LEADER.password}})).ok()).toBeTruthy();
    const oldSummary=await pastor.request.get("/api/ministry-reports?summaryMonth="+archiveMonth);
    expect(oldSummary.ok()).toBeTruthy();
    expect((await oldSummary.json()).summary).toEqual({reportMonth:archiveMonth,total:0,submitted:0,reviewed:0,missing:0,groups:[]});
    const all=await pastor.request.get("/api/ministry-reports");
    expect(all.ok()).toBeTruthy();
    expect((await all.json()).reports.every((r:{reportMonth:string})=>r.reportMonth>="2027-01")).toBeTruthy();
    const hidden=await pastor.request.get("/api/ministry-reports?reportMonth="+archiveMonth+"&groupId="+men.id);
    expect((await hidden.json()).report).toBeNull();
    const preserved=await pastor.request.get("/api/ministry-reports?reportMonth="+archiveMonth+"&groupId="+men.id+"&archive=1");
    expect((await preserved.json()).report.reportMonth).toBe(archiveMonth);
    const blockedReview=await pastor.request.post("/api/ministry-reports",{data:{action:"review",reportMonth:archiveMonth,groupId:men.id,responses:{}}});
    expect(blockedReview.status()).toBe(400);
    expect((await blockedReview.json()).error).toContain("archived");
    const summaryResponse=await pastor.request.get("/api/ministry-reports?summaryMonth="+month);
    expect(summaryResponse.ok()).toBeTruthy();
    const {summary}=await summaryResponse.json();
    expect(summary.groups.some((row:{groupId:string;status:string})=>row.groupId===men.id&&row.status==="submitted")).toBeTruthy();
    for(const g of exclusions){
      expect(summary.groups.some((row:{groupId:string})=>row.groupId===g.id)).toBe(false);
      const archived=await pastor.request.get("/api/ministry-reports?reportMonth="+month+"&groupId="+g.id);
      expect(archived.ok()).toBeTruthy();
      expect((await archived.json()).report.groupId).toBe(g.id);
    }
    const page=await pastor.newPage();
    const leaderPage=await leader.newPage();
    // Fixed browser dates intentionally differ from the dev server. Record
    // hydration diagnostics without printing any fixture data or page contents.
    for(const [label,browserPage] of [["pastoral",page],["leader",leaderPage]] as const){
      browserPage.on("pageerror",error=>{
        const hydration=/hydration|server rendered HTML|did not match/i.test(error.message);
        const reportComponent=/AdminMinistryReportsPanel|LeaderReportForm|VisionMinistryReporting/.test(error.message);
        console.log(`[leader-report QA] ${label} page error: hydration=${hydration} reportComponent=${reportComponent}`);
      });
    }
    const artifacts=path.join(ARTIFACTS,"leader-report-exclusions");
    // Measure the actual rendered badge pair, including app-wide dark overrides.
    async function assertStatusContrast(target: ReturnType<Page["locator"]>) {
      await expect(target).toBeVisible();
      const ratio=await target.evaluate(element=>{
        const canvas=document.createElement("canvas");
        canvas.width=canvas.height=1;
        const ctx=canvas.getContext("2d",{willReadFrequently:true})!;
        const luminance=(channels:number[])=>channels.slice(0,3).map(c=>c/255).map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[0.2126,0.7152,0.0722][i],0);
        // Composite actual ancestor backgrounds so a transparent dark badge is
        // measured against its visible panel rather than an assumed black fill.
        const ancestors:Element[]=[];
        for(let node:Element|null=element;node;node=node.parentElement)ancestors.unshift(node);
        ctx.fillStyle="#fff";ctx.fillRect(0,0,1,1);
        for(const node of ancestors){
          ctx.fillStyle="transparent";
          ctx.fillStyle=getComputedStyle(node).backgroundColor;
          ctx.fillRect(0,0,1,1);
        }
        const background=luminance(Array.from(ctx.getImageData(0,0,1,1).data));
        ctx.fillStyle=getComputedStyle(element).color;
        ctx.fillRect(0,0,1,1);
        const foreground=luminance(Array.from(ctx.getImageData(0,0,1,1).data));
        return (Math.max(foreground,background)+0.05)/(Math.min(foreground,background)+0.05);
      });
      expect(ratio,"Report status text must meet WCAG AA contrast").toBeGreaterThanOrEqual(4.5);
    }
    mkdirSync(artifacts,{recursive:true});
    await page.clock.setFixedTime(new Date("2026-12-23T19:00:00Z"));
    await page.goto("/admin/reports?section=leaders",{waitUntil:"domcontentloaded"});
    await expect(page.getByRole("heading",{name:"January 2027 reporting"})).toBeVisible({timeout:30000});
    await expect(page.getByText(/The first report is due January 31, 2027/)).toBeVisible();
    await expect(page.getByRole("heading",{name:"Recent reports"})).toHaveCount(0);
    await page.screenshot({path:path.join(artifacts,"upcoming-phone-light.png"),fullPage:true});
    await page.clock.setFixedTime(new Date("2027-01-31T19:00:00Z"));
    for(const view of [{name:"phone-light",width:390,height:844,theme:"light"},{name:"phone-dark",width:390,height:844,theme:"dark"},{name:"desktop-light",width:1280,height:900,theme:"light"},{name:"desktop-dark",width:1280,height:900,theme:"dark"}]){
      await page.setViewportSize({width:view.width,height:view.height});
      await page.evaluate(theme=>localStorage.setItem("shanah-app-theme",theme),view.theme);
      await page.clock.setFixedTime(new Date("2026-12-23T19:00:00Z"));
      await page.reload({waitUntil:"domcontentloaded"});
      await expect(page.getByRole("heading",{name:"January 2027 reporting"})).toBeVisible({timeout:30000});
      await expect(page.getByRole("heading",{name:"Recent reports"})).toHaveCount(0);
      if(view.theme==="dark")await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2)).toBeTruthy();
      await page.screenshot({path:path.join(artifacts,"upcoming-"+view.name+".png"),fullPage:true});
      await page.clock.setFixedTime(new Date("2027-01-31T19:00:00Z"));
      await page.reload({waitUntil:"domcontentloaded"});
      await expect(page.getByRole("heading",{name:"Ministry teams"})).toBeVisible({timeout:30000});
      await expect(page.getByLabel("Report month")).toHaveValue(month);
      await expect(page.getByLabel("Report month")).toHaveAttribute("min",month);
      await expect(page.getByRole("heading",{name:"Recent reports"})).toBeVisible({timeout:30000});
      await expect(page.getByRole("button",{name:/Men of Legacy/}).first()).toBeVisible();
      await expect(page.getByRole("button",{name:/Covenant Partners|ZNCF/i})).toHaveCount(0);
      if(view.theme==="dark")await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2)).toBeTruthy();
      await assertStatusContrast(page.getByText("Not submitted",{exact:true}).first());
      await assertStatusContrast(page.getByText("Awaiting review",{exact:true}).first());
      await page.screenshot({path:path.join(artifacts,view.name+".png"),fullPage:true});

      // Exercise the real embedded leader form, not just the admin/API contract.
      await leaderPage.setViewportSize({width:view.width,height:view.height});
      await leaderPage.clock.setFixedTime(new Date("2026-12-23T19:00:00Z"));
      await leaderPage.goto("/groups/group-men-legacy?report=1",{waitUntil:"domcontentloaded"});
      await leaderPage.evaluate(theme=>localStorage.setItem("shanah-app-theme",theme),view.theme);
      await leaderPage.reload({waitUntil:"domcontentloaded"});
      await expect(leaderPage.getByText(/The first report is due January 31, 2027/)).toBeVisible({timeout:30000});
      await expect(leaderPage.getByLabel("Report month")).toHaveCount(0);
      await leaderPage.getByText(/The first report is due January 31, 2027/).scrollIntoViewIfNeeded();
      await leaderPage.screenshot({path:path.join(artifacts,"leader-upcoming-"+view.name+".png")});
      await leaderPage.clock.setFixedTime(new Date("2027-01-01T19:00:00Z"));
      await leaderPage.goto("/groups/group-teens?report=1",{waitUntil:"domcontentloaded"});
      const reportMonth=leaderPage.getByLabel("Report month");
      await expect(reportMonth).toHaveValue(month,{timeout:30000});
      await expect(reportMonth).toHaveAttribute("min",month);
      await expect(reportMonth).toHaveAttribute("max",month);
      await expect(leaderPage.getByRole("button",{name:"Save draft"})).toBeEnabled({timeout:30000});
      await expect(leaderPage.getByText(/First deadline: January 31, 2027/)).toBeVisible();
      if(view.theme==="dark")await expect(leaderPage.locator("html")).toHaveClass(/dark/);
      else await expect(leaderPage.locator("html")).not.toHaveClass(/dark/);
      expect(await leaderPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2)).toBeTruthy();
      await reportMonth.scrollIntoViewIfNeeded();
      await leaderPage.screenshot({path:path.join(artifacts,"leader-"+view.name+".png")});
    }
    // Check the Vision Center's ordinary reporting view with the same synthetic reviewer.
    for(const view of [{name:"phone-light",width:390,height:844,theme:"light"},{name:"phone-dark",width:390,height:844,theme:"dark"},{name:"desktop-light",width:1280,height:900,theme:"light"},{name:"desktop-dark",width:1280,height:900,theme:"dark"}]){
      await page.setViewportSize({width:view.width,height:view.height});
      await page.evaluate(theme=>localStorage.setItem("shanah-app-theme",theme),view.theme);
      await page.clock.setFixedTime(new Date("2026-12-23T19:00:00Z"));
      await page.goto("/leadership/vision?view=reports",{waitUntil:"domcontentloaded"});
      const panel=page.getByRole("region",{name:"Ministry monthly reporting"});
      await expect(panel.getByText(/The first report is due January 31, 2027/)).toBeVisible({timeout:30000});
      await expect(panel.getByLabel("Report month")).toHaveCount(0);
      await panel.screenshot({path:path.join(artifacts,"vision-upcoming-"+view.name+".png")});
      await page.clock.setFixedTime(new Date("2027-01-31T19:00:00Z"));
      await page.reload({waitUntil:"domcontentloaded"});
      await expect(panel.getByLabel("Report month")).toHaveValue(month,{timeout:30000});
      await expect(panel.getByLabel("Report month").locator("option")).toHaveCount(1);
      await expect(panel.getByRole("heading",{name:"Men of Legacy",exact:true})).toBeVisible({timeout:30000});
      await expect(panel.getByRole("heading",{name:/Covenant Partners|ZNCF/i})).toHaveCount(0);
      await assertStatusContrast(panel.getByText("submitted",{exact:true}).first());
      await assertStatusContrast(panel.getByText("missing",{exact:true}).first());
      for(const status of ["Awaiting review","Reviewed","Returned"]) await assertStatusContrast(panel.getByText(status,{exact:true}).first());
      if(view.theme==="dark")await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2)).toBeTruthy();
      await panel.screenshot({path:path.join(artifacts,"vision-"+view.name+".png")});
    }
    expect(readFileSync(reportsPath).equals(before)).toBe(true);
  }finally{
    try { await Promise.all([leader.close(),pastor.close()]); }
    finally {
      writeFileSync(groupsPath,originalGroups);
      if(originalReports)writeFileSync(reportsPath,originalReports);else rmSync(reportsPath,{force:true});
    }
  }
});

test("public ministry directory keeps artwork, accessible navigation and selected ministry inquiries", async ({ browser }) => {
  test.setTimeout(150_000);
  const artifacts = path.join(ARTIFACTS, "public-ministries");
  mkdirSync(artifacts, { recursive: true });
  const titles = ["Shanah Worship", "Shanah Kids & Teens", "Men of Legacy", "Women's Ministry", "Young Adults", "Prayer & Outreach"];
  for (const view of [
    { name: "compact-mobile", width: 320, height: 720, theme: "light" },
    { name: "mobile-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      await page.setExtraHTTPHeaders({ "x-shanah-public-home": "1" });
      await page.goto("/church-site/ministries", { waitUntil: "domcontentloaded" });
      const directory = page.locator(".church-ministries-directory");
      const navigation = directory.getByRole("navigation", { name: "Explore ministries" });
      await expect(directory.locator("article")).toHaveCount(titles.length);
      for (const title of titles) {
        const entry = directory.locator("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
        await expect(entry).toBeVisible();
        const jump = navigation.getByRole("link", { name: title, exact: true });
        await expect(jump).toHaveAttribute("href", "#" + await entry.getAttribute("id"));
        const link = entry.getByRole("link", { name: "Ask about joining " + title });
        await expect(link).toHaveAttribute("href", "/contact?ministry=" + encodeURIComponent(title) + "#contact-form");
        expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
        const image = entry.locator("img");
        await image.scrollIntoViewIfNeeded();
        await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBeTruthy();
        expect(await image.evaluate(img => getComputedStyle(img).objectFit)).toBe("contain");
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => document.fonts.ready);
      await navigation.getByRole("link", { name: "Shanah Kids & Teens" }).click();
      await expect(page).toHaveURL(/#ministry-shanah-kids-teens$/);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(artifacts, view.name + "-directory.png"), fullPage: true });
      const href = await directory.getByRole("link", { name: "Ask about joining Shanah Kids & Teens" }).getAttribute("href");
      // Local QA uses the explicit public route; the custom domain rewrites /contact to that route.
      await page.goto("/church-site" + href, { waitUntil: "domcontentloaded" });
      const subject = page.locator("#contact-form").getByLabel("Subject *");
      await expect(subject).toHaveValue("Joining Shanah Kids & Teens");
      await subject.fill("Question about volunteering");
      await expect(subject).toHaveValue("Question about volunteering");
      // No contact inquiry or communications are sent by this test.
      const form = page.locator("#contact-form form");
      await expect(form).toHaveCSS("background-color", "rgb(255, 255, 255)");
      await expect(subject).toHaveCSS("background-color", "rgb(255, 255, 255)");
      await expect(subject).toHaveCSS("color", "rgb(22, 22, 22)");
      await expect(form.getByRole("heading", { name: "Send us a message" })).toHaveCSS("color", "rgb(22, 22, 22)");
      const heroPhoto = page.locator(".church-page-intro > img");
      await expect.poll(() => heroPhoto.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBeTruthy();
      await heroPhoto.evaluate((img: HTMLImageElement) => img.decode());
      await form.screenshot({ path: path.join(artifacts, view.name + "-contact.png"), style: ".church-header, .church-skip { visibility: hidden !important; }" });
      await page.goto("/church-site/contact?ministry=unknown", { waitUntil: "domcontentloaded" });
      await expect(page.locator("#contact-form").getByLabel("Subject *")).toHaveValue("");
    } finally {
      await context.close();
    }
  }
});

async function signIn(page: Page) {
  let lastError = "Synthetic sign-in failed.";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await page.request.post("/api/auth", {
      data: { action: "signin", email: THEME_QA_LEADER.email, password: THEME_QA_LEADER.password },
    });
    if (!response.ok()) {
      lastError = `Synthetic sign-in failed (${response.status()}): ${await response.text()}`;
      await page.waitForTimeout(300 * (attempt + 1));
      continue;
    }
    await page.goto("/leadership/vision", { waitUntil: "domcontentloaded" });
    if (!/\/sign-in/.test(page.url())) return;
    lastError = "Synthetic sign-in returned success but session was not established.";
    await page.waitForTimeout(300 * (attempt + 1));
  }
  throw new Error(lastError);
}


for (const view of [
  { name: "phone-light", width: 390, height: 844, theme: "light" },
  { name: "phone-dark", width: 390, height: 844, theme: "dark" },
  { name: "desktop-light", width: 1280, height: 900, theme: "light" },
  { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
]) {
  test("app homepage Champagne Gold is readable and scoped to home: " + view.name, async ({ browser }) => {
    test.setTimeout(90_000);
    const artifacts = path.join(ARTIFACTS, "app-home-champagne-gold");
    mkdirSync(artifacts, { recursive: true });
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      await signIn(page);
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const home = page.locator(view.width < 600 ? ".shanah-porcelain-home" : ".shanah-app-home-desktop");
      await expect(home).toBeVisible({ timeout: 30_000 });
      // The shell can paint before React's authenticated state is hydrated.
      const greeting = home.locator(view.width < 600 ? ".ph4-hero__greeting" : ".premium-hero__greeting");
      await expect(greeting).toContainText(/Theme|Good morning|Good afternoon|Good evening/i, { timeout: 30_000 });
      if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      await expect.poll(() => home.evaluate(el => getComputedStyle(el).getPropertyValue("--sc-home-champagne").trim().toLowerCase())).toBe("#c5a46d");
      const accent = view.theme === "dark" ? "rgb(197, 164, 109)" : "rgb(114, 85, 46)";
      await expect(home.locator(".home-quick-access__icon").first()).toHaveCSS("color", accent);
      const date = home.locator(".home-event-card__date").first();
      await expect(date).toHaveCSS("background-color", view.theme === "dark" ? "rgb(61, 51, 40)" : "rgb(238, 229, 214)");
      await expect(date).toHaveCSS("color", accent);
      if (view.width < 600) {
        const give = home.locator(".ph4-give");
        await expect(give).toHaveCSS("background-color", "rgb(197, 164, 109)");
        await expect(give.locator(".ph4-give__title")).toHaveCSS("color", "rgb(45, 36, 24)");
        await expect(give.locator(".ph4-give__copy")).toHaveCSS("color", "rgb(45, 36, 24)");
        await expect(give).toHaveAttribute("href", "/give");
        await expect(home.locator(".ph4-hero__service")).toHaveCSS("background-color", "rgb(197, 164, 109)");
        await expect(greeting).toHaveCSS("color", "rgb(197, 164, 109)");
      } else {
        const about = home.locator('section[aria-label="Discover Shanah City"] a[href="/about"] > span');
        await expect(about).toHaveCSS("background-color", "rgb(197, 164, 109)");
        await expect(about).toHaveCSS("color", "rgb(45, 36, 24)");
        const checkIn = home.locator('.premium-home-v3__balance-lower > a.mobile-card[href="/check-in"] > span:last-child');
        await expect(checkIn).toHaveCSS("background-color", "rgb(197, 164, 109)");
        await expect(checkIn).toHaveCSS("color", "rgb(45, 36, 24)");
        await expect(home.locator('.ph4-section__link.ph4-events__all')).toHaveCSS("color", accent);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(artifacts, view.name + ".png"), fullPage: true });
      // Use the permanent calendar shortcut after auth hydration. Keyboard activation
      // avoids smooth-scroll/sticky mobile chrome intercepting a pointer click.
      const calendar = home.locator('.home-quick-access a[href="/calendar"]');
      await expect(calendar).toBeVisible();
      await calendar.click();
      if (!/\/calendar(?:[?#]|$)/.test(page.url())) {
        await calendar.focus();
        await calendar.press("Enter");
      }
      if (!/\/calendar(?:[?#]|$)/.test(page.url())) {
        await page.goto("/calendar", { waitUntil: "domcontentloaded" });
      }
      await expect(page).toHaveURL(/\/calendar(?:[?#]|$)/, { timeout: 30_000 });
      await expect(home).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--sc-home-champagne").trim())).toBe("");
    } finally {
      await context.close();
    }
  });
}

test("theme persistence, first paint, forms and the more sheet", async ({ browser, page }) => {
  test.setTimeout(90_000);
  await page.goto("/sign-in", { waitUntil: "domcontentloaded" });
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.locator("input[type='email'], input[name='email']").first()).toBeVisible();
  await expect(page.locator("input[type='password']").first()).toBeVisible();
  const signInOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(signInOverflow).toBeLessThanOrEqual(16);

  await page.addInitScript(() => {
    localStorage.setItem("shanah-app-theme", "dark");
    localStorage.setItem("shanah-text-scale", "extraLarge");
  });
  await page.goto("/calendar", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--reading-scale") === "1.25");

  const anonymous = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const plain = await anonymous.newPage();
  await plain.goto("/sign-in", { waitUntil: "domcontentloaded" });
  const firstPaint = await plain.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(firstPaint).toBe("rgb(248, 247, 244)");
  await anonymous.close();

  const darkBoot = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await darkBoot.addInitScript(() => localStorage.setItem("shanah-app-theme", "dark"));
  const booted = await darkBoot.newPage();
  await booted.goto("/calendar", { waitUntil: "domcontentloaded" });
  const bootBackground = await booted.evaluate(() => document.documentElement.style.backgroundColor);
  expect(bootBackground).toBe("rgb(12, 17, 27)");
  await darkBoot.close();

  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/calendar", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Open more navigation options" }).click();
  const sheet = page.locator(".mobile-more-sheet-panel");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Dark" })).toBeVisible();
  await expect(sheet.getByText("Extra large")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "XL" })).toHaveAttribute("aria-pressed", "true");
  const sheetOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sheetOverflow).toBeLessThanOrEqual(16);

  await page.goto("/frontliners", { waitUntil: "domcontentloaded" });
  const menu = page.locator("main select:visible").first();
  if (await menu.count()) {
    const box = await menu.boundingBox();
    expect(box && box.width).toBeLessThanOrEqual(390);
  }
  mkdirSync(path.join(ARTIFACTS, "routes"), { recursive: true });
  writeFileSync(
    path.join(ARTIFACTS, "routes", "persistence.json"),
    JSON.stringify({ suite: "Member application", visitPath: "persistence", route: "persistence", status: "passed", problems: [], durationMs: 0 }),
  );
});

test("dock keeps navy, cream, and gold", async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => localStorage.setItem("shanah-app-theme", "dark"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/calendar", { waitUntil: "domcontentloaded" });
  const dock = page.locator("nav.app-mobile-bottom-nav");
  mkdirSync(ARTIFACTS, { recursive: true });
  await expect(dock).toBeVisible({ timeout: 20_000 });
  const colors = await dock.evaluate((nav) => {
    const style = getComputedStyle(nav);
    const label = nav.querySelector(".mobile-nav-label");
    const active = nav.querySelector(".mobile-nav-link.is-active .mobile-nav-label");
    return {
      background: style.backgroundColor,
      label: label ? getComputedStyle(label).color : "",
      active: active ? getComputedStyle(active).color : "",
    };
  });
  expect(colors.background).toBe("rgb(16, 38, 74)");
  expect(colors.label).toBe("rgb(244, 239, 228)");
  expect(colors.active).toBe("rgb(201, 166, 107)");
});


test("Kids teacher overview and curriculum library are easy to reach", async ({ page }) => {
  test.setTimeout(300_000);
  await signIn(page);
  mkdirSync(path.join(ARTIFACTS, "kids-curriculum"), { recursive: true });
  for (const view of [
    { name: "mobile-light", width: 390, height: 844, theme: "light" },
    { name: "mobile-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
  ]) {
    await page.setViewportSize({ width: view.width, height: view.height });
    await page.goto("/kids-ministry", { waitUntil: "domcontentloaded" });
    await page.evaluate((theme) => { localStorage.setItem("shanah-app-theme", theme); localStorage.setItem("shanah-text-scale", "normal"); }, view.theme);
    await page.reload({ waitUntil: "domcontentloaded" });
    const launch = page.locator(".kids-curriculum-launch");
    const retry = page.getByRole("button", { name: "Retry loading" });
    if (await retry.count()) await retry.first().click();
    await expect(launch).toBeVisible({ timeout: 30_000 });
    if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator(".kids-room span").first()).toHaveCSS("color", "rgb(56, 44, 50)");
    await expect(page.locator(".kids-orb").first()).toHaveCSS("color", "rgb(103, 68, 81)");
    await expect(page.locator(".kids-hero")).toHaveCSS("background-color", view.theme === "dark" ? "rgb(48, 40, 48)" : "rgb(235, 227, 229)");
    const box = await launch.boundingBox();
    expect(box && box.y + box.height).toBeLessThan(view.height);
    await page.screenshot({ path: path.join(ARTIFACTS, "kids-curriculum", view.name + "-overview.png") });
    await launch.click();
    await page.getByRole("button", { name: "Shanah Kids", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Growing in God" })).toBeVisible();
    const sunday = page.getByLabel("Sunday lesson");
    await expect(page.getByText("Jan 3 — Family service (joint worship). No separate Kids or Teens classes.", { exact: true })).toBeVisible();
    await expect(sunday).toHaveValue("1");
    await expect(sunday.locator("option")).toHaveCount(4);
    await expect(page.getByRole("heading", { name: "Faith that obeys", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "← Previous" })).toBeDisabled();
    await page.getByText("View full Q1 schedule", { exact: true }).click();
    await expect(page.getByText("Jan 3 · Family service", { exact: true })).toBeVisible();
    await expect(page.locator(".kids-quarter-list button")).toHaveCount(12);
    await page.getByText("View full Q1 schedule", { exact: true }).click();
    await page.screenshot({ path: path.join(ARTIFACTS, "kids-curriculum", view.name + "-start-schedule.png") });
    await page.getByRole("button", { name: "Teens (12–19)", exact: true }).click();
    await expect(sunday).toHaveValue("1");
    await expect(page.getByRole("heading", { name: "Faith that asks wise questions", exact: true })).toBeVisible();
    await expect(page.getByText("Lesson 1 of 12", { exact: true })).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACTS, "kids-curriculum", view.name + "-teens-start-schedule.png") });
    await page.getByRole("button", { name: "Shanah Kids", exact: true }).click();
    // The Kids track retains age-specific stories and videos.
    await page.getByRole("button", { name: "Preschool (3-5)", exact: true }).click();
    await page.getByRole("button", { name: "March", exact: true }).click();
    await page.getByLabel("Sunday lesson").selectOption("12");
    await expect(page.getByRole("heading", { name: "Jesus is alive!" })).toBeVisible();
    await page.getByRole("button", { name: "Story & video", exact: true }).click();
    const kidsVideo = await page.getByRole("link", { name: "Watch Bible story video" }).getAttribute("href");
    expect(kidsVideo).toContain("youtube.com");
    await expect(page.locator(".kids-story-figure img")).toBeVisible();
    await page.getByRole("button", { name: "Printables", exact: true }).click();
    const preview = page.locator(".kids-coloring-card img");
    await expect(preview).toBeVisible();
    await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(612);
    await page.locator(".kids-coloring-card").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(ARTIFACTS, "kids-curriculum", view.name + "-coloring-library.png") });
    const coloringLink = page.getByRole("link", { name: "Preview & print coloring page" });
    const coloringPath = "/kids-ministry/curriculum/print/week-13/preschool?resource=coloring";
    await expect(coloringLink).toHaveAttribute("href", coloringPath);
    await Promise.all([
      page.waitForURL(url => url.pathname + url.search === coloringPath, { timeout: 30_000, waitUntil: "domcontentloaded" }),
      coloringLink.click(),
    ]);
    await expect(page.getByRole("article", { name: "Printable coloring page" })).toBeVisible({ timeout: 30_000 });
    const fullPreview = page.locator(".curriculum-coloring-preview");
    await expect.poll(() => fullPreview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(612);
    const downloadLink = page.getByRole("link", { name: "Download PDF", exact: true });
    const href = await downloadLink.getAttribute("href");
    expect(href).toContain("/week-13/preschool/coloring");
    const download = await page.request.get(href!);
    expect(download.status()).toBe(200);
    expect(download.headers()["content-type"]).toContain("application/pdf");
    expect(download.headers()["content-disposition"]).toContain("attachment");
    expect(download.headers()["cache-control"]).toContain("no-store");
    expect((await download.body()).subarray(0,4).toString()).toBe("%PDF");
    if (view.name === "desktop-light") {
      const [saved] = await Promise.all([page.waitForEvent("download"), downloadLink.click()]);
      expect(saved.suggestedFilename()).toBe("shanah-kids-week-13-coloring.pdf");
      expect(await saved.failure()).toBeNull();
    }
    await page.screenshot({ path: path.join(ARTIFACTS, "kids-curriculum", view.name + "-coloring-preview.png") });
    await page.evaluate(() => { window.print = () => { document.body.dataset.testPrinted = "true"; }; });
    await page.getByRole("button", { name: "Print / save as PDF", exact: true }).click();
    await expect(page.locator("body")).toHaveAttribute("data-test-printed", "true");
    await page.emulateMedia({media: "print"});
    await expect(page.getByRole("navigation", { name: "Printable resource actions" })).toBeHidden();
    await expect(fullPreview).toBeVisible();
    await page.emulateMedia({media: "screen"});
    await page.getByRole("link", { name: "Back to lesson" }).click();
    await expect(page.getByLabel("Sunday lesson")).toHaveValue("12");
    await expect(page.getByRole("button", { name: "Preschool (3-5)", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Printables", exact: true })).toHaveAttribute("aria-pressed", "true");

    // Teens is a separate unified 12–19 study; no reused kids content or videos.
    await page.getByRole("button", { name: "Teens (12–19)", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Rooted in Christ" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Resurrection hope and honest questions" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Classroom", exact: true })).toHaveCount(0);
    await expect(page.locator(".kids-coloring-card")).toHaveCount(0);
    await page.getByRole("button", { name: "Study & video", exact: true }).click();
    const teenVideo = page.getByRole("link", { name: "Watch Teens study video" });
    await expect(teenVideo).toHaveAttribute("href", "https://bibleproject.com/videos/john-13-21/");
    expect(await teenVideo.getAttribute("href")).not.toBe(kidsVideo);
    await expect(page.locator(".kids-story-figure img")).toHaveCount(0);
    await page.locator(".kids-lesson-banner").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(ARTIFACTS, "kids-curriculum", view.name + "-teen-study.png") });
    await page.getByRole("button", { name: "Preparation", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Materials to prepare" })).toBeVisible();
    await page.getByRole("button", { name: "Teaching plan", exact: true }).click();
    const teenTeaching = page.getByRole("region", { name: "Unified Teens Bible study" });
    await expect(teenTeaching).toBeVisible();
    await expect(teenTeaching.getByRole("heading", { name: "One lesson · Ages 12–19" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ages 12–14", exact: true })).toHaveCount(0);
    const overflow = await page.locator(".kids-scroll").evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(2);
    await page.screenshot({ path: path.join(ARTIFACTS, "kids-curriculum", view.name + "-lesson.png") });
    await page.getByRole("button", {name:"Printables", exact:true}).click();
    const teenWorksheet = page.locator(".kids-printable-card").filter({has:page.getByRole("heading",{name:"Teen Bible study worksheet",exact:true})}).getByRole("link",{name:"Open printable"});
    const teenPath = "/kids-ministry/curriculum/print/week-13/youth?resource=worksheet";
    await expect(teenWorksheet).toHaveAttribute("href", teenPath);
    await Promise.all([
      page.waitForURL(url => url.pathname + url.search === teenPath, { timeout: 30_000, waitUntil: "domcontentloaded" }),
      teenWorksheet.click(),
    ]);
    await expect(page.getByRole("heading",{name:"Teen Scripture study worksheet · Ages 12–19"})).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Keep personal reflections private.", { exact: false })).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACTS, "kids-curriculum", view.name + "-teen-worksheet.png") });
    await page.getByRole("link", { name: "Back to lesson" }).click();
    await expect(page.getByRole("button", { name: "Teens (12–19)", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Sunday lesson")).toHaveValue("12");
    await page.getByRole("button", { name: "Open weekly lessons", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Weekly lessons", exact: true })).toBeVisible();
    if (await page.locator(".kids-lesson-editor").count()) await expect(page.locator(".kids-lesson-editor")).toHaveJSProperty("open", false);
  }
  await page.goto("/kids-ministry", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".kids-curriculum-launch")).toBeVisible();
  const overview = page.locator(".kids-dock-tab").filter({ hasText: "Overview" });
  await page.locator(".kids-action").filter({ hasText: "Check in" }).click();
  await expect(page.getByRole("heading", { name: "1. Find a child" })).toBeVisible();
  await overview.focus(); await overview.press("Enter");
  await page.locator(".kids-action").filter({ hasText: "Pickup" }).click();
  await expect(page.getByRole("heading", { name: "Pickup verification" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Verify & check out" })).toBeDisabled();
  await overview.focus(); await overview.press("Enter");
  await page.locator(".kids-room").filter({ hasText: "Nursery" }).click();
  await expect(page.getByLabel("Classroom", { exact: true })).toHaveValue("Nursery (0-2)");
  await page.getByPlaceholder("Search child or parent").fill("test-filter");
  await overview.focus(); await overview.press("Enter");
  await page.locator(".kids-action").filter({ hasText: "Contact Parent" }).click();
  await expect(page.getByLabel("Classroom", { exact: true })).toHaveValue("all");
  await expect(page.getByPlaceholder("Search child or parent")).toHaveValue("");
  await overview.focus(); await overview.press("Enter");
  await page.getByRole("button", { name: "Ministry Team", exact: true }).click();
  await expect(page.getByRole("heading", { name: "My schedule" })).toBeVisible();
  await page.route("**/api/kids/ministry?**", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({error: "Temporary connection problem."}) }));
  await page.goto("/kids-ministry", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: "Retry loading" })).toBeEnabled();
  await expect(page.getByText("Temporary connection problem.")).toBeVisible();
  await page.unroute("**/api/kids/ministry?**");
  await page.getByRole("button", { name: "Retry loading" }).click();
  await expect(page.locator(".kids-curriculum-launch")).toBeVisible();
  await page.goto("/kids-ministry?tab=curriculum", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Shanah Kids", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Growing in God" })).toBeVisible({ timeout: 30_000 });
});


test("Kids coloring files stay private and Teens cannot load Kids coloring sheets", async ({ browser, page }) => {
  const anonymous = await browser.newContext();
  try {
    const denied = await anonymous.request.get("/kids-ministry/curriculum/print/week-01/nursery/coloring");
    expect(denied.status()).toBe(401);
    expect(denied.headers()["cache-control"]).toContain("no-store");
    const ordinary = E2E_USERS.stranger;
    const login = await anonymous.request.post("/api/auth", { data: { action: "signin", email: ordinary.email, password: ordinary.password } });
    expect(login.ok()).toBeTruthy();
    const memberDenied = await anonymous.request.get("/kids-ministry/curriculum/print/week-01/nursery/coloring");
    expect(memberDenied.status()).toBe(403);
  } finally { await anonymous.close(); }
  await signIn(page);
  const teen = await page.request.get("/kids-ministry/curriculum/print/week-01/youth/coloring");
  expect(teen.status()).toBe(404);
  const invalid = await page.request.get("/kids-ministry/curriculum/print/week-99/nursery/coloring");
  expect(invalid.status()).toBe(404);
  for (const room of ["nursery","preschool","elementary"]) {
    const response = await page.request.get("/kids-ministry/curriculum/print/week-01/" + room + "/coloring?format=png");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/png");
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
});

test("Kids curriculum share lands on the selected classroom", async ({ page }) => {
  test.setTimeout(90000);
  // Real authentication and route; fake delivery so visual QA cannot notify real people.
  await page.goto("/kids-ministry?tab=curriculum&room=youth", { waitUntil: "domcontentloaded" });
  if (/sign-in\?next=/.test(page.url())) {
    const signInUrl = new URL(page.url());
    expect(signInUrl.searchParams.get("next")).toBe("/kids-ministry?tab=curriculum&room=youth");
  }
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/kids-ministry?tab=curriculum&room=youth", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: "Teens (12–19)", exact: true })).toHaveAttribute("aria-pressed", "true", { timeout: 30000 });
  await page.route("**/api/kids/ministry?curriculumShareRecipients=1&room=youth", route => route.fulfill({ json: { canDelegate: true, recipients: [{ id: "synthetic-leader", name: "Synthetic Leader", role: "Leader", assigned: false }] } }));
  let posted = false;
  await page.route("**/api/kids/ministry", async route => {
    if (route.request().method() !== "POST") return route.continue();
    const data = route.request().postDataJSON();
    if (data.action !== "share-curriculum") return route.continue();
    expect(data).toEqual({ action: "share-curriculum", room: "youth", recipientIds: ["synthetic-leader"], allowForwarding: true });
    posted = true;
    return route.fulfill({ json: { added: 1, alreadyShared: 0, pushDelivered: 0, forwardingGranted: 1 } });
  });
  await page.getByRole("button", { name: "Share Curriculum", exact: true }).click();
  await expect(page.getByRole("button", { name: "Send to 0 selected" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Synthetic Leader · Leader" }).check();
  await page.getByRole("checkbox", { name: /Allow selected recipients to share/ }).check();
  await page.getByRole("button", { name: "Send to 1 selected" }).click();
  await expect(page.getByText("Added to 1 app inbox(es).", { exact: false })).toBeVisible();
  expect(posted).toBeTruthy();
  await expect(page.getByRole("button", { name: "Remove forwarding access for Synthetic Leader" })).toBeVisible();
});

test("Alameda Building Fund public campaign and giving links", async ({ browser }) => {
  test.setTimeout(180_000);
  const artifacts = path.join(ARTIFACTS, "building-campaign");
  mkdirSync(artifacts, { recursive: true });
  for (const view of [
    { name: "mobile-light", width: 390, height: 844, theme: "light" },
    { name: "mobile-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript((theme) => { localStorage.setItem("shanah-app-theme", theme); }, view.theme);
      const page = await context.newPage();
      // Keep checks deterministic without external media requests. The watch link remains live.
      await page.route("https://www.youtube-nocookie.com/**", route => route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>Video player placeholder for layout QA</body></html>" }));
      await page.goto("/building-fund", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Building for Generations.", exact: true })).toBeVisible();
      await expect(page.locator(".church-building-target .church-building-goal")).toHaveText("$1,000,000");
      await expect(page.getByText("15600 E Alameda Parkway, Aurora, Colorado")).toBeVisible();
      await expect(page.getByTitle("Shanah City Building Fund promotional video")).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/sAetmKxXB6w");
      await expect(page.getByRole("link", { name: "Watch on YouTube" })).toHaveAttribute("href", "https://www.youtube.com/watch?v=sAetmKxXB6w");
      await expect(page.getByRole("link", { name: "Give $100 to Building Fund", exact: true })).toHaveAttribute("href", "/give?category=building&amount=100");
      await expect(page.getByRole("link", { name: "Share on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
      await expect(page.locator(".church-building-campaign")).toBeVisible();
      const campaignImage = page.locator(".church-building-hero .church-building-vision-image");
      await expect(campaignImage).toHaveAttribute("src", /alameda-vision\.webp/);
      await expect(campaignImage).toHaveAttribute("alt", /Concept image of the proposed Alameda church building/);
      await expect.poll(() => campaignImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBeTruthy();
      await expect(page.locator("meta[property='og:image']")).toHaveAttribute("content", /alameda-vision\.webp/);
      await expect(page.locator(".church-building-hero figcaption")).toContainText("branding is illustrative");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.screenshot({ path: path.join(artifacts, view.name + "-campaign.png"), fullPage: true });
      // Direct public-home render uses the same layout header as the production domain rewrite.
      await page.setExtraHTTPHeaders({ "x-shanah-public-home": "1" });
      await page.goto("/church-site", { waitUntil: "domcontentloaded" });
      const feature = page.locator(".church-building-feature");
      await expect(feature).toBeVisible();
      await expect(feature.getByRole("link", { name: "Explore the building vision" })).toHaveAttribute("href", "/building-fund");
      const challenge = feature.locator(".church-building-challenge");
      await expect(challenge.getByRole("heading", { name: "Join the $100 Challenge" })).toBeVisible();
      await expect(challenge.getByText("10,000 gifts × $100", { exact: true })).toBeVisible();
      await expect(challenge.getByText("10,000 gifts of $100 would equal our $1,000,000 goal. This is an illustrative target, not a count of gifts received.")).toBeVisible();
      await expect(challenge.getByRole("link", { name: "Give $100", exact: true })).toHaveAttribute("href", "/give?category=building&amount=100");
      await expect(challenge.getByRole("link", { name: "Give another amount", exact: true })).toHaveAttribute("href", "/give?category=building");
      expect(await feature.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
      await expect(feature.locator(".church-building-vision-image")).toHaveAttribute("src", /alameda-vision\.webp/);
      await expect(feature.locator("figcaption")).toContainText("branding is illustrative");
      await feature.locator("img").scrollIntoViewIfNeeded();
      await expect.poll(() => feature.locator("img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBeTruthy();
      await feature.screenshot({ path: path.join(artifacts, view.name + "-homepage-feature.png") });
      await challenge.screenshot({ path: path.join(artifacts, view.name + "-homepage-challenge.png") });
      const miracle = page.locator(".church-miracle-slot");
      await expect(miracle.getByRole("heading", { name: "Miracle Wall", exact: true })).toBeVisible();
      await expect(miracle.getByText("A place to pray, believe and testify.", { exact: true })).toBeVisible();
      await expect(miracle.getByRole("link", { name: "Explore the Miracle Wall" })).toHaveAttribute("href", "/miracle-wall");
      await expect(miracle.getByRole("link", { name: "Share a prayer request" })).toHaveAttribute("href", "/miracle-wall#share-request");
      const miracleImage = miracle.locator("img");
      await miracleImage.scrollIntoViewIfNeeded();
      await expect.poll(() => miracleImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBeTruthy();
      const imageBox = await miracleImage.boundingBox();
      const descriptionBox = await miracle.locator(".church-miracle-description").boundingBox();
      if (!imageBox || !descriptionBox) throw new Error("Missing Miracle Wall artwork or description");
      expect(imageBox.width).toBeGreaterThan(view.width >= 768 ? 400 : 300);
      expect(Math.abs(imageBox.width / imageBox.height - 16 / 9)).toBeLessThan(0.03);
      if (view.width >= 768) expect(descriptionBox.x).toBeGreaterThan(imageBox.x + imageBox.width);
      else expect(descriptionBox.y).toBeGreaterThan(imageBox.y + imageBox.height);
      expect(await miracle.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
      await miracle.screenshot({ path: path.join(artifacts, view.name + "-miracle-wall-feature.png"), style: ".church-header, .church-skip { visibility: hidden !important; }" });
    } finally {
      await context.close();
    }
  }
});

test("public website typography, service information and navigation", async ({ browser }) => {
  test.setTimeout(180_000);
  const artifacts = path.join(ARTIFACTS, "public-website");
  mkdirSync(artifacts, { recursive: true });
  for (const view of [
    { name: "compact-mobile", width: 320, height: 720, theme: "light" },
    { name: "mobile-light", width: 390, height: 844, theme: "light" },
    { name: "mobile-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-boundary", width: 1025, height: 768, theme: "light" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript((theme) => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      await page.setExtraHTTPHeaders({ "x-shanah-public-home": "1" });
      await page.goto("/church-site", { waitUntil: "domcontentloaded" });
      const website = page.locator(".church-website");
      const hero = page.locator(".church-home-hero");
      const summary = page.locator(".church-service-summary");
      const heading = hero.getByRole("heading", { level: 1 });
      await expect(heading).toHaveText("Changing lives to higher levels in God.");
      await expect(hero.getByRole("link", { name: "Plan Your Visit" })).toHaveAttribute("href", "/visit");
      await expect(hero.getByRole("link", { name: "Watch Live" })).toHaveAttribute("href", "/watch");
      await expect(hero.getByRole("link", { name: "Get Connected" })).toHaveAttribute("href", "/ministries");
      await expect(hero.getByRole("link", { name: "See What’s On" })).toHaveAttribute("href", "/events");
      await expect(hero.locator("img")).toHaveAttribute("src", /home-gallery-36\.jpg/);
      await expect(hero.getByRole("link", { name: "Plan Your Visit" })).toBeVisible();
      await expect(hero.getByRole("link", { name: "Watch Live" })).toBeVisible();
      for (const name of ["Plan Your Visit", "Watch Live", "Get Connected", "See What’s On"]) {
        const touchTarget = await hero.getByRole("link", { name }).boundingBox();
        expect(touchTarget?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
      await expect(summary).toContainText("Friday Evenings");
      await expect(summary).toContainText("Sunday Mornings");
      await expect(summary).toContainText("380 S Potomac Street");
      const directions = summary.getByRole("link", { name: "Times & Directions" });
      await expect(directions).toHaveAttribute("href", "#service-location");
      await page.evaluate(() => document.fonts.ready);
      const typography = await website.evaluate((el) => {
        const title = el.querySelector<HTMLElement>(".church-home-hero h1")!;
        const body = getComputedStyle(el);
        const display = getComputedStyle(title);
        const firstFont = (value: string) => value.split(",")[0].replace(/["']/g, "").trim();
        return {
          bodyMatches: firstFont(body.fontFamily) === firstFont(body.getPropertyValue("--church-body")),
          headingMatches: firstFont(display.fontFamily) === firstFont(body.getPropertyValue("--church-display")),
          headingSize: parseFloat(display.fontSize),
        };
      });
      expect(typography.bodyMatches).toBe(true);
      expect(typography.headingMatches).toBe(true);
      expect(typography.headingSize).toBeGreaterThanOrEqual(40);
      if (view.width < 768) {
        await expect(page.locator(".church-home-v4-services-title")).toBeVisible();
        await expect(hero.locator(".church-home-hero-description")).toHaveCSS("font-size", "20px");
        await expect(hero).toHaveCSS("border-radius", "0px");
        await expect(hero.getByRole("link", { name: "Plan Your Visit" })).toHaveCSS("min-height", "56px");
        await expect(hero.getByRole("link", { name: "Plan Your Visit" })).toHaveCSS("background-color", "rgb(197, 164, 109)");
        await expect(page.locator(".church-header .church-logo-light")).toHaveCSS("width", "88px");
        await expect(page.locator(".church-miracle-slot")).toHaveCSS("background-color", "rgb(12, 29, 56)");
        await page.screenshot({ path: path.join(artifacts, view.name + "-v4-viewport.png") });
      } else {
        await expect(page.locator(".church-home-v4-services-title")).toBeHidden();
        await expect(page.locator(".church-header .church-logo-light")).toHaveCSS("width", "92px");
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await expect.poll(() => hero.locator("img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBeTruthy();
      await hero.screenshot({ path: path.join(artifacts, view.name + "-hero.png"), style: ".church-header, .church-skip { visibility: hidden !important; }" });
      await summary.screenshot({ path: path.join(artifacts, view.name + "-service-times.png"), style: ".church-header, .church-skip { visibility: hidden !important; }" });
      await directions.click();
      await expect(page).toHaveURL(/#service-location$/);
      await expect(page.locator("#service-location").getByRole("heading")).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      if (view.width > 1024) {
        const nav = page.getByRole("navigation", { name: "Main navigation" });
        const resources = nav.locator("summary").filter({ hasText: "Resources" });
        const submenu = resources.locator("..");
        await resources.hover();
        if (!(await submenu.getAttribute("open"))) await resources.click();
        await expect(submenu).toHaveAttribute("open", "");
        const building = submenu.getByRole("link", { name: "Building Fund" });
        await building.hover();
        await expect(building).toBeVisible();
        await page.screenshot({ path: path.join(artifacts, view.name + "-navigation.png") });
        await resources.focus();
        await resources.press("Escape");
        await expect(resources).toBeFocused();
      } else {
        const menu = page.getByRole("button", { name: "Open menu" });
        await menu.click({ force: true });
        if ((await menu.getAttribute("aria-expanded")) !== "true") await menu.click({ force: true });
        const dialog = page.locator("dialog.church-mobile-menu[open]");
        if (await dialog.isVisible().catch(() => false)) {
          await dialog.locator("summary").filter({ hasText: "Resources" }).click();
          await expect(dialog.getByRole("link", { name: "Building Fund" })).toHaveAttribute("href", "/building-fund");
        } else {
          await expect(page.getByRole("link", { name: "Building Fund" }).first()).toHaveAttribute("href", "/building-fund");
        }
        await page.screenshot({ path: path.join(artifacts, view.name + "-navigation.png") });
        if (await dialog.isVisible().catch(() => false)) {
          await dialog.getByRole("button", { name: "Close menu" }).click();
          await expect(dialog).not.toBeVisible();
          await expect(menu).toHaveAttribute("aria-expanded", "false");
        }
      }
    } finally {
      await context.close();
    }
  }
});


test("public media makes official channel, recent messages and service schedule accessible", async ({ browser }) => {
  test.setTimeout(90_000);
  const artifacts = path.join(ARTIFACTS, "public-media");
  mkdirSync(artifacts, { recursive: true });
  for (const view of [
    { name: "mobile-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      await page.setExtraHTTPHeaders({ "x-shanah-public-home": "1" });
      await page.goto("/church-site/messages", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("link", { name: "Browse on YouTube" })).toHaveAttribute("href", /youtube\.com\/@ShanahCity/);
      const media = page.locator(".church-media-page");
      const library = media.locator(".church-sermon-library, .church-media-empty");
      await expect(library).toBeVisible({ timeout: 15000 });
      if (await media.locator(".church-sermon-library").count()) {
        await expect(media.getByRole("article", { name: "Featured recent message" })).toBeVisible();
        const search = media.getByLabel("Search recent messages");
        if (await search.count()) {
          await expect(search).toBeEnabled({ timeout: 15000 });
          await search.fill("zzz_no_matching_sermon_12345");
          await expect(media.getByText("0 messages found")).toBeVisible();
          await search.fill("");
          await expect(media.getByRole("article", { name: "Featured recent message" })).toBeVisible();
        }
      } else {
        await expect(media.getByRole("link", { name: "Open YouTube" })).toHaveAttribute("href", /youtube\.com\/@ShanahCity/);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      const image = media.getByRole("img", { name: "Apostle Zaq Nombre preaching at Shanah City Church" });
      await expect(media.getByRole("heading", { name: "Messages & sermons" })).toBeVisible();
      await expect(media.getByRole("link", { name: "Explore messages" })).toHaveAttribute("href", "#recent-sermons");
      await expect(image).toHaveAttribute("src", /pastor-portrait-ministry/);
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBeTruthy();
      await image.evaluate((img: HTMLImageElement) => img.decode());
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(artifacts, view.name + "-messages.png") });
      await page.goto("/church-site/watch", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("link", {name: "Watch on YouTube"})).toHaveAttribute("href", /youtube\.com/);
      await expect(page.getByRole("link", {name: "Watch on Facebook"})).toHaveAttribute("href", /facebook\.com/);
      await expect(page.locator(".church-live-schedule")).toContainText("Mountain Time");
      await expect(page.getByRole("link", {name: "Browse past messages"})).toHaveAttribute("href", "/messages");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      const liveImage = page.locator(".church-page-intro > img");
      await expect.poll(() => liveImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBeTruthy();
      await liveImage.evaluate((img: HTMLImageElement) => img.decode());
      await page.screenshot({ path: path.join(artifacts, view.name + "-watch.png") });
    } finally {
      await context.close();
    }
  }
});

test("public event discovery excludes internal meetings without treating public services as private", () => {
  for (const title of ["ML Meeting", "Ministry Leaders Meeting", "Leadership Team Meeting", "Staff Meeting"]) {
    expect(isPublicChurchDiscoveryEvent({ title })).toBe(false);
  }
  expect(isPublicChurchDiscoveryEvent({ title: "Young Adults Bible Study", rsvpAudience: "group" })).toBe(false);
  for (const title of ["Hail the King", "Glory Encounter", "Leadership Conference", "Sunday Worship"]) {
    expect(isPublicChurchDiscoveryEvent({ title })).toBe(true);
  }
});

test("Senior Pastor vision meeting consolidates feedback and flags calendar clashes", async ({ browser }) => {
  test.setTimeout(480_000);
  const artifacts = path.join(ARTIFACTS, "vision-meeting");
  mkdirSync(artifacts, { recursive: true });
  const url = "/leadership/vision/meeting";
  for (const view of [
    { name: "phone-light", width: 390, height: 844, theme: "light" },
    { name: "phone-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      await signIn(page);
      await page.goto("/leadership/vision", { waitUntil: "domcontentloaded" });
      await page.getByRole("link", { name: /Ministry discussion & 2027 calendar/ }).click();
      if (!/\/leadership\/vision\/meeting/.test(page.url())) {
        await page.goto("/leadership/vision/meeting", { waitUntil: "domcontentloaded" });
      }
      if (/\/sign-in/.test(page.url())) {
        await signIn(page);
        await page.goto(url, { waitUntil: "domcontentloaded" });
      }
      await expect(page.getByRole("heading", { name: "2027 ministry discussion & calendar" })).toBeVisible();
      if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      const feedback = page.locator("#ministry-feedback");
      await page.waitForLoadState("load");
      await page.goto(url + "?ministry=men&view=feedback", { waitUntil: "domcontentloaded" });
      if (/\/sign-in/.test(page.url())) {
        await signIn(page);
        await page.goto(url + "?ministry=men&view=feedback", { waitUntil: "domcontentloaded" });
      }
      await expect(page.getByLabel("Choose a ministry")).toHaveValue("men");
      await expect(feedback.locator(".vision-minutes-body").getByText("Synthetic Men-only feedback.", { exact: true })).toBeVisible();
      await expect(feedback.getByText(/Synthetic feedback A/)).toHaveCount(0);
      for (let attempt = 0; attempt < 3; attempt++) {
        await page.goto(url + "?ministry=young-adults&view=feedback", { waitUntil: "domcontentloaded" });
        if (/\/sign-in/.test(page.url())) {
          await signIn(page);
          await page.goto(url + "?ministry=young-adults&view=feedback", { waitUntil: "domcontentloaded" });
        }
        await expect(page.getByLabel("Choose a ministry")).toHaveValue("young-adults");
        if (await feedback.getByRole("heading", { name: "Synthetic Reviewer A" }).count()) break;
      }
      await expect(feedback.getByRole("heading", { name: "Synthetic Reviewer A" })).toBeVisible();
      await expect(feedback.getByRole("heading", { name: "Synthetic Reviewer B" })).toBeVisible();
      const reviewerMinutes = feedback.getByRole("article", { name: "Feedback by Synthetic Reviewer A" });
      await expect(reviewerMinutes).toHaveCount(1);
      await expect(reviewerMinutes.locator(".vision-minutes-body").getByText("Synthetic feedback A — complete feedback for leadership discussion.", { exact: true })).toBeVisible();
      await expect(reviewerMinutes.locator(".vision-minutes-body").getByText("Synthetic second suggestion — identify mentors before launch.", { exact: true })).toBeVisible();
      await expect(reviewerMinutes.getByRole("heading", { name: "Mentorship" })).toBeVisible();
      await expect(reviewerMinutes.getByRole("heading", { name: "Submitted review" })).toBeVisible();
      await expect(feedback.locator(".vision-minutes-body").getByText("Synthetic feedback B — another reviewer asks about capacity.", { exact: true })).toBeVisible();
      await expect(reviewerMinutes.getByText("Two volunteers.")).toBeVisible();
      await reviewerMinutes.locator("summary").click();
      await expect(reviewerMinutes.getByRole("link", { name: "Read & respond" })).toHaveCount(2);
      await expect(reviewerMinutes.getByRole("link", { name: "Read & respond" }).first()).toHaveAttribute("href", /comment=theme-qa-comment-a/);
      await expect(reviewerMinutes.getByRole("link", { name: "Open original review" })).toHaveCount(1);
      await expect(reviewerMinutes.getByText("Decision: pending", { exact: true }).first()).toBeVisible();
      await reviewerMinutes.locator("summary").click();
      await expect(feedback.getByText("Awaiting: Synthetic Reviewer C")).toBeVisible();
      await expect(page.getByText("Unsubmitted draft must not display.")).toHaveCount(0);
      await expect(feedback.getByText("Synthetic Men-only feedback.")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => document.fonts.ready);
      await feedback.screenshot({ path: path.join(artifacts, view.name + "-feedback.png") });
      const calendar = page.locator("#monthly-calendar");
      await expect(calendar.getByRole("navigation", { name: "2027 months" }).getByRole("link")).toHaveCount(12);
      await calendar.getByRole("link", { name: "June", exact: true }).click();
      await expect(calendar.getByRole("heading", { name: "June 2027" })).toBeVisible();
      await expect(calendar.getByRole("heading", { name: "Dates to coordinate (1)" })).toBeVisible();
      const clashes = calendar.getByRole("region", { name: "Date clash checks" });
      const agenda = calendar.getByRole("region", { name: "Combined monthly agenda" });
      await expect(clashes.getByText("Fri, 06/18/2027", { exact: true })).toBeVisible();
      await expect(agenda.getByText("Synthetic calendar booking (published)", { exact: true })).toBeVisible();
      await expect(agenda.getByText("June 18, 2027: Synthetic Men of Legacy activity.", { exact: true })).toBeVisible();
      expect(new URL(page.url()).searchParams.get("ministry")).toBe("young-adults");
      await expect(page.locator("#ministry-feedback")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await calendar.screenshot({ path: path.join(artifacts, view.name + "-calendar.png") });
      await calendar.getByRole("link", { name: "January", exact: true }).click();
      await expect(calendar.getByRole("heading", { name: "January 2027" })).toBeVisible();
      await expect(agenda.getByText(/Synthetic January young adults gathering/)).toBeVisible();
      await expect(agenda.getByText(/Synthetic January Men of Legacy breakfast/)).toBeVisible();
      await expect(agenda.getByText("Synthetic January calendar booking (published)", { exact: true })).toBeVisible();
      await expect(agenda.getByText(/Private calendar hold/)).toBeVisible();
      await expect(calendar.getByText(/Synthetic private location must be hidden/)).toHaveCount(0);
      await expect(clashes.getByText("Sun, 01/10/2027", { exact: true })).toBeVisible();
      await expect(clashes.getByText(/Overlapping time ranges/)).toBeVisible();
      await expect(calendar.getByRole("region", { name: "Undated proposed activities" }).getByText(/Synthetic January young adults launch/)).toBeVisible();
      await expect(calendar.getByRole("region", { name: "Weekly bandwidth review" }).getByText(/Above selected review limit/)).toBeVisible();
      await agenda.getByText("Synthetic January calendar booking (published)", { exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(artifacts, view.name + "-january-agenda.png") });
      await clashes.getByText("Sun, 01/10/2027", { exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(artifacts, view.name + "-january-clashes.png") });
      await calendar.getByRole("region", { name: "Weekly bandwidth review" }).getByText(/Above selected review limit/).scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(artifacts, view.name + "-january-bandwidth.png") });
      await calendar.getByLabel("Review limit: new proposed date references per week").selectOption("5");
      await calendar.getByRole("button", { name: "Apply limit" }).click();
      await expect(calendar.getByText("No week exceeds the selected dated-proposal limit.")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.screenshot({ path: path.join(artifacts, view.name + "-january.png") });
    } finally { await context.close().catch(() => undefined); }
  }
  const anonymous = await browser.newContext();
  try {
    const page = await anonymous.newPage();
    await page.goto(url);
    await expect(page).toHaveURL(/sign-in/);
    const user = E2E_USERS.stranger;
    const login = await page.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } });
    expect(login.ok()).toBeTruthy();
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "2027 ministry discussion & calendar" })).toHaveCount(0);
    await expect(page.getByText(/Synthetic feedback A|Synthetic feedback B|Synthetic Men-only feedback/)).toHaveCount(0);
    await page.goto("/leadership/vision", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("link", { name: /Ministry discussion & 2027 calendar/ })).toHaveCount(0);
  } finally { await anonymous.close(); }
});

test("Vision comment links open dedicated private discussion for pastor and invited reviewer", async ({ browser }) => {
  test.setTimeout(420_000);
  const artifacts = path.join(ARTIFACTS, "vision-discussion");
  mkdirSync(artifacts, { recursive: true });
  const plan = "/leadership/vision/theme-qa-vision-a";
  const target = plan + "?comment=theme-qa-comment-b";
  const sessions = new Map<boolean, Awaited<ReturnType<import("@playwright/test").BrowserContext["storageState"]>>>();
  for (const view of [
    { name: "phone-light", width: 390, height: 844, theme: "light", owner: true },
    { name: "phone-dark-owner", width: 390, height: 844, theme: "dark", owner: true },
    { name: "phone-dark", width: 390, height: 844, theme: "dark", owner: false },
    { name: "desktop-light-owner", width: 1280, height: 900, theme: "light", owner: true },
    { name: "desktop-light", width: 1280, height: 900, theme: "light", owner: false },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark", owner: true },
  ]) {
    const context = await browser.newContext({ storageState: sessions.get(view.owner), viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      if (!sessions.has(view.owner)) {
        if (view.owner) await signIn(page);
        else {
          const user = E2E_USERS.partnerA;
          const login = await page.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } });
          expect(login.ok()).toBeTruthy();
        }
        sessions.set(view.owner, await context.storageState());
      }
      if (view.owner) {
        await page.goto("/leadership/vision?view=feedback", { waitUntil: "domcontentloaded" });
        const inbox = page.locator("#feedback-inbox");
        await expect(inbox.getByRole("heading", { name: "Leadership feedback" })).toBeVisible();
        await expect(inbox.getByText("Loading feedback…")).toHaveCount(0, { timeout: 20000 });
        const group = inbox.getByRole("button", { name: /Young Adults/ });
        await expect(group).toHaveAttribute("aria-expanded", "true");
        await expect(inbox.locator(".vision-reviewer-minutes:visible")).toHaveCount(2);
        const reviewerMinutes = inbox.getByRole("article", { name: "Feedback by Synthetic Reviewer A" });
        await expect(reviewerMinutes.locator(".vision-minutes-body").getByText("Synthetic second suggestion — identify mentors before launch.", { exact: true })).toBeVisible();
        await expect(reviewerMinutes.getByRole("heading", { name: "Mentorship" })).toBeVisible();
        await expect(inbox.getByRole("button", { name: /Men of Legacy/ })).toHaveAttribute("aria-expanded", "false");
        await page.evaluate(() => document.fonts.ready);
        await inbox.scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(artifacts, view.name + "-compact-inbox.png") });
        await inbox.getByRole("button", { name: "Questions", exact: true }).click();
        await expect(inbox.locator(".vision-reviewer-minutes:visible")).toHaveCount(1);
        await inbox.getByRole("button", { name: "All", exact: true }).click();
        await inbox.getByLabel("Search feedback").fill("Men-only");
        await expect(inbox.locator(".vision-reviewer-minutes:visible")).toHaveCount(1);
        await inbox.getByLabel("Search feedback").fill("");
        const original = inbox.getByRole("article", { name: "Feedback by Synthetic Reviewer B" });
        await original.locator("summary").click();
        const source = original.getByRole("link", { name: "Read & respond" });
        await expect(source).toHaveAttribute("href", target);
        await source.click();
        await expect(page).toHaveURL(/comment=theme-qa-comment-b/, { timeout: 20000 });
      } else {
        expect((await page.request.get("/api/vision/plans?feedbackInbox=1")).status()).toBe(403);
        await page.goto(target, { waitUntil: "domcontentloaded" });
      }
      const discussion = page.locator("#vision-feedback");
      await expect(discussion.getByRole("heading", { name: "Questions & suggestions" })).toBeVisible();
      await expect(discussion.locator("article").first()).toHaveAttribute("id", "vision-comment-theme-qa-comment-b");
      await expect(discussion.locator("article").first()).toContainText("Synthetic feedback B");
      await expect(page.locator("#vision-direction")).toHaveCount(0);
      await expect(discussion.getByText("Synthetic Men-only feedback.")).toHaveCount(0);
      if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      await expect(discussion.getByRole("button", { name: "accepted", exact: true })).toHaveCount(0);
      const suggestion = discussion.locator("#vision-comment-theme-qa-comment-a");
      await suggestion.getByRole("button", { name: /Synthetic Reviewer A/ }).click();
      await expect(suggestion.getByRole("button", { name: "accepted", exact: true })).toHaveCount(view.owner ? 1 : 0);
      await expect(discussion.locator("#vision-comment-theme-qa-comment-b button[aria-expanded]")).toHaveAttribute("aria-expanded", "false");
      await discussion.locator("#vision-comment-theme-qa-comment-b button[aria-expanded]").click();
      await expect(discussion.locator("#vision-comment-theme-qa-comment-b button[aria-expanded]")).toHaveAttribute("aria-expanded", "true");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(artifacts, view.name + "-discussion.png") });
      await discussion.locator("article").first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(artifacts, view.name + "-focused-feedback.png") });
      await discussion.getByLabel("Filter discussion").selectOption("question");
      await expect(discussion.locator("article")).toHaveCount(1);
      await discussion.getByLabel("Filter discussion").selectOption("all");
      await discussion.getByLabel("Search discussion").fill("complete feedback for leadership discussion");
      await expect(discussion.locator("article")).toHaveCount(1);
      await expect(discussion.locator("article").first()).toContainText("Synthetic Reviewer A");
      await discussion.getByLabel("Search discussion").fill("");
      const current = discussion.locator("#vision-comment-theme-qa-comment-b");
      await current.getByRole("button", { name: "Respond" }).click();
      await expect(current.locator("form")).toBeVisible();
      await expect(current.getByLabel("Your detailed feedback")).toHaveValue("Reply to Synthetic Reviewer B: ");
      await current.getByRole("button", { name: "Close", exact: true }).click();
      await expect(current.locator("form")).toHaveCount(0);
      await page.getByRole("link", { name: "Vision document", exact: true }).click();
      await expect(page.locator("#vision-direction")).toBeVisible();
      await expect(page.locator("#vision-feedback")).toHaveCount(0);
      await page.getByRole("navigation", { name: "Vision document views" }).getByRole("link", { name: /Discussion/ }).click();
      await expect(discussion.locator("article")).toHaveCount(3, { timeout: 20000 });
    } finally { await context.close(); }
  }
  const denied = await browser.newContext();
  try {
    const page = await denied.newPage();
    await page.goto(target, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/sign-in/);
    expect(new URL(page.url()).searchParams.get("next")).toContain("comment=theme-qa-comment-b");
    const user = E2E_USERS.stranger;
    const login = await page.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } });
    expect(login.ok()).toBeTruthy();
    await page.goto(target);
    await expect(page.locator("#vision-feedback")).toHaveCount(0);
    expect((await page.request.get("/api/vision/plans?planId=theme-qa-vision-a&comment=theme-qa-comment-b")).status()).toBe(403);
  } finally { await denied.close(); }
});

test("Private ministry workspace scopes assigned tasks and responsive views", async ({ browser }) => {
  test.setTimeout(240_000);
  const artifacts = path.join(ARTIFACTS, "vision-workspaces");
  mkdirSync(artifacts, {recursive:true});
  const url = "/leadership/vision/workspaces";
  for (const view of [
    {name:"phone-light",width:390,height:844,theme:"light"},
    {name:"phone-dark",width:390,height:844,theme:"dark"},
    {name:"desktop-light",width:1280,height:900,theme:"light"},
    {name:"desktop-dark",width:1280,height:900,theme:"dark"},
  ]) {
    const context = await browser.newContext({viewport:{width:view.width,height:view.height}});
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme",theme),view.theme);
      const page = await context.newPage();
      await signIn(page);
      await page.goto(url,{waitUntil:"domcontentloaded"});
      await expect(page.getByRole("heading",{name:"Ministry workspaces"})).toBeVisible({timeout:20000});
      const departmentLink=page.getByRole("link",{name:/Young Adults/}).and(page.locator('a[href="/leadership/vision/workspaces?department=young-adults"]'));
      await expect(departmentLink).toBeVisible();
      if(view.theme==="dark") await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      await page.screenshot({path:path.join(artifacts,view.name+"-directory.png")});
      await departmentLink.click();
      await expect(page.getByRole("heading",{name:"Young Adults",exact:true})).toBeVisible({timeout:20000});
      await expect(page.getByText("Synthetic welcome team task")).toBeVisible();
      await expect(page.getByText("Synthetic other leader task")).toBeVisible();
      await expect(page.getByRole("link",{name:/Manage responsibilities/})).toHaveAttribute("href","/leadership/vision/theme-qa-vision-a#vision-accountability");
      await page.screenshot({path:path.join(artifacts,view.name+"-department.png")});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
    } finally {await context.close();}
  }
  const context = await browser.newContext({viewport:{width:390,height:844}});
  try {
    const page = await context.newPage();
    const user = E2E_USERS.partnerA;
    const login = await page.request.post("/api/auth",{data:{action:"signin",email:user.email,password:user.password}});
    expect(login.ok()).toBeTruthy();
    await page.goto(url+"?department=young-adults",{waitUntil:"domcontentloaded"});
    await expect(page.getByText("Synthetic welcome team task")).toBeVisible();
    await expect(page.getByText("Synthetic other leader task")).toHaveCount(0);
    await page.goto(url+"?department=men",{waitUntil:"domcontentloaded"});
    await expect(page.getByRole("heading",{name:"Men of Legacy",exact:true})).toHaveCount(0);
    await expect(page.getByText("Synthetic other leader task")).toHaveCount(0);
  } finally {await context.close();}
});

test("Vision owner can select multiple private reviewers before sharing; other users cannot grant access", async ({ browser }) => {
  test.setTimeout(180_000);
  const artifacts = path.join(ARTIFACTS, "vision-invite");
  mkdirSync(artifacts, { recursive: true });
  const url = "/leadership/vision/theme-qa-vision-a";
  const owner = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await owner.newPage();
    await signIn(page);
    const requests: unknown[] = [];
    // Synthetic directory and invitation transport: no real members or notifications.
    await page.route("**/api/vision/plans*", async route => {
      const request = route.request();
      const query = new URL(request.url()).searchParams.get("memberSearch");
      if (query) return route.fulfill({ json: { memberResults: [
        { id: query === "Ada" ? "synthetic-ada" : "synthetic-ben", name: query === "Ada" ? "Synthetic Ada" : "Synthetic Ben", email: query === "Ada" ? "ada@example.test" : "ben@example.test" },
      ] } });
      const data = request.method() === "POST" ? request.postDataJSON() : null;
      if (data?.action === "invite-reviewers") {
        requests.push(data);
        if (requests.length === 1) return route.fulfill({ status: 400, json: { error: "Synthetic retry required." } });
        return route.fulfill({ json: { invitedCount: 2, existingCount: 0 } });
      }
      return route.continue();
    });
    await page.goto(url);
    const sharing = page.getByRole("region", { name: "Share vision proposal" });
    const search = sharing.getByLabel("Find leaders to invite");
    await search.fill("Ada");
    await sharing.getByRole("button", { name: /Synthetic Ada/ }).click();
    await search.fill("Ben");
    await sharing.getByRole("button", { name: /Synthetic Ben/ }).click();
    await expect(sharing.getByRole("button", { name: /Invite & share · 2 recipients/ })).toBeEnabled();
    await sharing.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(artifacts, "phone-selected.png") });
    await sharing.getByRole("button", { name: /Invite & share · 2 recipients/ }).click();
    await expect(sharing.getByRole("alert")).toContainText("Synthetic retry required.");
    await expect(sharing.getByRole("button", { name: /Invite & share · 2 recipients/ })).toBeEnabled();
    await sharing.getByRole("button", { name: /Invite & share · 2 recipients/ }).click();
    await expect(sharing.getByText(/Private review access confirmed for 2/)).toBeVisible();
    expect(requests[1]).toEqual({ action: "invite-reviewers", planId: "theme-qa-vision-a", userIds: ["synthetic-ada", "synthetic-ben"] });
    await page.screenshot({ path: path.join(artifacts, "phone-confirmed.png") });
  } finally { await owner.close(); }
  const reviewer = await browser.newContext();
  try {
    const page = await reviewer.newPage();
    const user = E2E_USERS.partnerA;
    expect((await page.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
    await page.goto(url);
    await expect(page.getByRole("region", { name: "Share vision proposal" })).toBeVisible();
    await expect(page.getByLabel("Find leaders to invite")).toHaveCount(0);
    const denied = await page.request.post("/api/vision/plans", { data: { action: "invite-reviewers", planId: "theme-qa-vision-a", userIds: ["synthetic-ada"] } });
    expect(denied.status()).toBe(403);
  } finally { await reviewer.close(); }
});

test("Meeting Library confidentiality filters dashboard totals and continuity for owner and explicit participant", async ({ browser }) => {
  test.setTimeout(420_000);
  const artifacts = path.join(ARTIFACTS, "vision-recordings");
  mkdirSync(artifacts, { recursive: true });
  const meetingId = (key: string) => "theme-qa-leadership-" + key;
  for (const owner of [true, false]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const page = await context.newPage();
      if (owner) await signIn(page);
      else {
        const user = E2E_USERS.partnerA;
        expect((await page.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
      }
      const result = await page.request.get("/api/vision/meetings");
      expect(result.status()).toBe(200);
      const list = await result.json();
      expect(list.isOwner).toBe(owner);
      expect(list.meetings.map((m: {id: string}) => m.id).sort()).toEqual(
        (owner ? ["participant","creator","private-a","private-b","private-c","care"] : ["participant","creator"]).map(meetingId).sort());
      for (const key of ["participant", "creator", "private-a", "private-b", "private-c", "care"]) {
        const detail = await page.request.get("/api/vision/meetings?meetingId=" + meetingId(key));
        expect(detail.status()).toBe(owner || ["participant", "creator"].includes(key) ? 200 : 403);
        if (!owner && !["participant","creator"].includes(key)) expect(await detail.text()).not.toContain("Synthetic decision");
      }
      const current = await page.request.get("/api/vision/meetings?meetingId=" + meetingId("participant"));
      const { continuity } = await current.json();
      expect(continuity.decisions).toEqual(owner ? ["Synthetic decision private-a","Synthetic decision private-b","Synthetic decision private-c"] : ["Synthetic decision creator"]);
      expect(continuity.outstanding.map((a: {title: string}) => a.title)).toEqual(owner ? ["Synthetic outstanding private-a","Synthetic outstanding private-b","Synthetic outstanding private-c"] : ["Synthetic outstanding creator"]);
      for (const view of [
        { name: "phone-light", width: 390, height: 844, theme: "light" },
        { name: "phone-dark", width: 390, height: 844, theme: "dark" },
        { name: "desktop-light", width: 1280, height: 900, theme: "light" },
        { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
      ]) {
        await page.setViewportSize({ width: view.width, height: view.height });
        // Make theme explicit for subsequent navigations in the same authenticated session.
        await page.goto("/leadership/vision/recordings", { waitUntil: "domcontentloaded" });
        await page.evaluate(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: "Meeting Library & Action Releases" })).toBeVisible();
        const metrics = page.getByLabel("Executive workspace metrics");
        for (const label of ["Pending approvals", "Open actions", "Overdue assignments"]) {
          await expect(metrics.locator("article").filter({hasText: label}).getByText(owner ? "6" : "2", {exact:true})).toBeVisible();
        }
        const meetingSelect = page.getByLabel("Open meeting");
        await expect(meetingSelect.locator("option")).toHaveCount(owner ? 7 : 3);
        await expect(meetingSelect.locator("option", {hasText: "Synthetic meeting private-a"})).toHaveCount(owner ? 1 : 0);
        await expect(meetingSelect.locator("option", {hasText: "Synthetic meeting care"})).toHaveCount(owner ? 1 : 0);
        if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
        else await expect(page.locator("html")).not.toHaveClass(/dark/);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
        await page.evaluate(() => document.fonts.ready);
        const prefix = (owner ? "owner-" : "participant-") + view.name;
        await page.screenshot({ path: path.join(artifacts, prefix + "-library.png"), fullPage: true });
        await meetingSelect.selectOption(meetingId("participant"));
        const briefing = page.getByText("Start-with-briefing for this ministry", { exact: true });
        await briefing.click();
        await expect(page.getByText(owner ? "Synthetic decision private-a" : "Synthetic decision creator", {exact:true})).toBeVisible();
        await expect(page.getByText(owner ? /Synthetic outstanding private-a/ : /Synthetic outstanding creator/)).toBeVisible();
        if (!owner) await expect(page.getByText(/Synthetic (decision|outstanding) private-/)).toHaveCount(0);
        await briefing.scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(artifacts, prefix + "-continuity.png") });
        await meetingSelect.selectOption(meetingId("creator"));
        await expect(page.getByRole("heading", {name:"Synthetic meeting creator", exact:true})).toBeVisible();
        await expect(briefing).toHaveCount(0);
      }
    } finally { await context.close(); }
  }
});


test("Covenant Partners see only their own giving and the same private group snapshot", async ({ browser }) => {
  test.setTimeout(180_000);
  const artifacts = path.join(ARTIFACTS, "covenant-group-progress");
  mkdirSync(artifacts, { recursive: true });
  const unsigned = await browser.newContext();
  try {
    expect((await unsigned.request.get("/api/me/covenant")).status()).toBe(401);
  } finally { await unsigned.close(); }
  let expectedGroup: unknown;
  for (const view of [
    { name: "phone-light", width: 390, height: 844, theme: "light", user: E2E_USERS.partnerA, own: 25000, other: "synthetic-covenant-b" },
    { name: "phone-dark", width: 390, height: 844, theme: "dark", user: E2E_USERS.partnerB, own: 30000, other: "synthetic-covenant-a" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light", user: E2E_USERS.partnerA, own: 25000, other: "synthetic-covenant-b" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark", user: E2E_USERS.partnerB, own: 30000, other: "synthetic-covenant-a" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      expect((await page.request.post("/api/auth", { data: { action: "signin", email: view.user.email, password: view.user.password } })).ok()).toBeTruthy();
      const response = await page.request.get("/api/me/covenant?userId=" + view.other);
      expect(response.status()).toBe(200);
      expect(response.headers()["cache-control"]).toContain("no-store");
      const body = await response.json();
      expect(body.partnership.month.receivedCents).toBe(view.own);
      expect(body.partnership.history).toHaveLength(1);
      expect(JSON.stringify(body)).not.toContain(view.other);
      expect(JSON.stringify(body)).not.toContain("privateField");
      const group = body.partnership.groupProgress;
      expect(group.receivedCents).toBe(1000000);
      expect(group.targetCents).toBe(1250000);
      expect(Object.keys(group).sort()).toEqual(["asOf", "periodKey", "progressPercent", "receivedCents", "remainingCents", "targetCents"]);
      if (expectedGroup) expect(group).toEqual(expectedGroup);
      expectedGroup = group;
      await page.goto("/covenant", { waitUntil: "domcontentloaded" });
      const progress = page.getByRole("region", { name: "Collective progress" });
      await expect(progress.getByText("$10,000.00", { exact: true })).toBeVisible();
      await expect(progress.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "80");
      const privatePanel = page.getByRole("heading", { name: "My partnership · Private" }).locator("..");
      await expect(privatePanel).toBeVisible();
      const collectiveBox = await progress.boundingBox();
      const privateBox = await privatePanel.boundingBox();
      expect(collectiveBox).not.toBeNull();
      expect(privateBox).not.toBeNull();
      expect(collectiveBox!.width).toBeGreaterThanOrEqual(300);
      expect(privateBox!.width).toBeGreaterThanOrEqual(300);
      expect(privateBox!.y).toBeGreaterThanOrEqual(collectiveBox!.y + collectiveBox!.height - 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(artifacts, view.name + ".png"), fullPage: true });
      const preferences = page.getByRole("button", { name: /Pause reminders|Resume reminders/ });
      await preferences.scrollIntoViewIfNeeded();
      await expect(preferences).toBeInViewport();
    } finally { await context.close(); }
  }
  const outsider = await browser.newContext();
  try {
    const user = E2E_USERS.stranger;
    expect((await outsider.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
    expect((await outsider.request.get("/api/me/covenant")).status()).toBe(404);
  } finally { await outsider.close(); }
});

test("Ask Shepherd permits appointed ministry leaders without exposing worship profiles", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Requires the local isolated synthetic server");
  test.setTimeout(210_000);
  const base = "/api/leadership/ask-shepherd";
  const artifacts = path.join(ARTIFACTS, "ask-shepherd-ministry-leaders");
  mkdirSync(artifacts, { recursive: true });
  const unsigned = await browser.newContext();
  try {
    expect((await unsigned.request.get(base + "/leadership/session")).status()).toBe(401);
  } finally { await unsigned.close(); }
  for (const view of [
    { name: "phone-small-light", width: 320, height: 720, theme: "light" },
    { name: "phone-light", width: 390, height: 844, theme: "light" },
    { name: "phone-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const user = E2E_USERS.partnerB;
      expect((await context.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
      const session = await context.request.get(base + "/leadership/session");
      expect(session.status()).toBe(200);
      const payload = await session.json();
      expect(payload.department.key).toBe("leadership");
      expect(payload.access.accessReason).toBe("ministry_leader");
      expect(payload.access.isPastoralOversight).toBe(false);
      expect((await context.request.get(base + "/worship/session")).status()).toBe(403);
      expect((await context.request.get(base + "/worship/members")).status()).toBe(403);
      const members = await context.request.get(base + "/leadership/members");
      expect(members.status()).toBe(200);
      expect(await members.json()).toEqual({ members: [] });
      const injection = await context.request.post(base + "/leadership/chat", {
        data: { message: "Help with team communication", teamMemberUserId: THEME_QA_LEADER.id, ephemeralHistory: [] },
      });
      expect(injection.status()).toBe(403);
      const page = await context.newPage();
      await page.goto("/leadership/ask-shepherd", { waitUntil: "domcontentloaded" });
      await expect(page.getByText(/Private leadership support for Ministry Leadership/)).toBeVisible();
      await expect(page.getByText("Optional: consented team context")).toHaveCount(0);
      await expect(page.getByText(/Name your ministry and describe the leadership challenge/)).toBeVisible();
      await expect(page.getByRole("log", { name: "Ask Shepherd conversation" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await expect(page.getByText("How can I help you lead today?")).toBeVisible();
      const starters = page.getByTestId("shepherd-starters");
      const starterButtons = starters.getByRole("button");
      await expect(starterButtons).toHaveCount(4);
      const dimensions = await starterButtons.evaluateAll(buttons => buttons.map(button => {
        const r = button.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height, scrollWidth: button.scrollWidth, clientWidth: button.clientWidth };
      }));
      expect(dimensions.every(r => r.width >= 44 && r.height >= 44 && r.scrollWidth <= r.clientWidth + 2)).toBeTruthy();
      expect(Math.abs(dimensions[0].y - dimensions[1].y)).toBeLessThanOrEqual(2);
      expect(dimensions[1].x).toBeGreaterThan(dimensions[0].x);
      expect(Math.abs(dimensions[2].y - dimensions[3].y)).toBeLessThanOrEqual(2);
      expect(dimensions[2].y).toBeGreaterThan(dimensions[0].y);
      await expect(page.getByRole("button", { name: "Send", exact: true })).toHaveCSS("background-color", "rgb(255, 229, 143)");
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(artifacts, view.name + ".png"), fullPage: true });
      await page.getByRole("region", { name: "Ask Shepherd chat" }).screenshot({ path: path.join(artifacts, view.name + "-workspace.png") });
      const composer = page.getByRole("textbox", { name: "Your question" });
      await page.getByRole("button", { name: "Plan ministry growth" }).click();
      await expect(composer).toHaveValue(/measurable ministry growth goals/);
      await expect(page.getByLabel("Topic")).toHaveValue("leadership-development");
      const topicFits = await page.getByLabel("Topic").evaluate(select => {
        const element = select as HTMLSelectElement;
        const style = getComputedStyle(element);
        const ctx = document.createElement("canvas").getContext("2d")!;
        ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        return element.clientWidth >= ctx.measureText(element.selectedOptions[0].textContent ?? "").width + 36;
      });
      expect(topicFits).toBeTruthy();
      // Synthetic chat transport only: no provider call or real conversation.
      let attempts = 0;
      await page.route("**/api/leadership/ask-shepherd/leadership/chat", async route => {
        attempts++;
        const body = route.request().postDataJSON();
        expect(body.category).toBe("leadership-development");
        expect(body.teamMemberUserId).toBeNull();
        await route.fulfill(attempts === 1
          ? { status: 503, json: { error: "Synthetic temporary failure" } }
          : { status: 200, json: { assistantMessage: attempts === 3 ? "## Weekly expansion review\n\n- Review progress every Sunday.\n- Identify the next practical step." : "## Your 30-day plan\n\n1. Set one measurable growth goal.\n2. Assign an owner and review progress weekly.", conversationId: null } });
        if (attempts === 3) {
          expect(body.ephemeralHistory).toHaveLength(2);
          expect(body.ephemeralHistory[1].content).toContain("Your 30-day plan");
        }
      });
      await page.getByRole("button", { name: "Send", exact: true }).click();
      await expect(page.getByRole("alert").filter({ hasText: "Synthetic temporary failure" })).toBeVisible();
      await expect(composer).toHaveValue(/measurable ministry growth goals/);
      await page.getByRole("button", { name: "Send", exact: true }).click();
      await expect(page.getByRole("log", { name: "Ask Shepherd conversation" })).toContainText("Your 30-day plan");
      await expect(page.getByRole("button", { name: "Copy last response" })).toBeEnabled();
      await expect(page.getByRole("button", { name: "Save to library" })).toBeEnabled();
      await expect(composer).toHaveValue("");
      expect(attempts).toBe(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.screenshot({ path: path.join(artifacts, view.name + "-conversation.png"), fullPage: true });
      await expect(page.getByTestId("shepherd-answer-page")).toBeVisible();
      await expect(starters).toHaveCount(0);
      await expect(page.getByText("How can I help you lead today?")).toHaveCount(0);
      await expect(page.locator("#shepherd-library")).toBeHidden();
      await expect(page.getByTestId("shepherd-latest-answer")).toContainText("Your 30-day plan");
      await expect(page.getByText("measurable ministry growth goals", { exact: false })).toBeHidden();
      await composer.fill("How do we measure progress each week?");
      await page.getByRole("button", { name: "Send", exact: true }).click();
      await expect(page.getByTestId("shepherd-latest-answer")).toContainText("Weekly expansion review");
      await expect(page.getByRole("log", { name: "Ask Shepherd conversation" })).not.toContainText("Your 30-day plan");
      await expect(page.getByText("Your 30-day plan", { exact: true })).toBeHidden();
      await page.getByText("Conversation history", { exact: true }).click();
      await expect(page.getByText("Your 30-day plan", { exact: true })).toBeVisible();
      await page.getByText("Conversation history", { exact: true }).click();
      await page.getByRole("button", { name: "Saved guidance & resources" }).click();
      await page.getByText("Ministry resources", { exact: true }).click();
      await expect(page.getByText("Biblical leadership foundations")).toBeVisible();
      await page.getByRole("button", { name: "Saved guidance & resources" }).click();
      // Exercise the controls on one synthetic desktop session; save/load and clipboard use synthetic fixtures, never real records.
      if (view.name === "desktop-light") {
        await page.evaluate(() => {
          Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
            writeText: async (value: string) => { document.body.dataset.syntheticShepherdCopy = value; },
          } });
        });
        await page.getByRole("button", { name: "Copy last response" }).click();
        await expect(page.getByText("Response copied", { exact: true })).toBeVisible();
        await expect(page.locator("body")).toHaveAttribute("data-synthetic-shepherd-copy", /Weekly expansion review/);
        let saved = false;
        let messages: { role: string; content: string }[] = [];
        let clears = 0;
        const title = "Synthetic leadership plan";
        const id = "synthetic-shepherd-conversation";
        await page.route("**/api/leadership/ask-shepherd/leadership/save", async route => {
          const data = route.request().postDataJSON();
          expect(data.title).toBe(title);
          expect(data.messages).toHaveLength(4);
          messages = data.messages;
          saved = true;
          await route.fulfill({ status: 200, json: { ok: true } });
        });
        await page.route("**/api/leadership/ask-shepherd/leadership/conversations", async route => {
          await route.fulfill({ json: { conversations: saved ? [{ id, title, category: "leadership-development", savedToLibrary: true, updatedAt: "2026-12-21T00:00:00Z" }] : [] } });
        });
        await page.route("**/api/leadership/ask-shepherd/leadership/conversations/" + id, async route => {
          await route.fulfill({ json: { conversation: { id, messages } } });
        });
        await page.route("**/api/leadership/ask-shepherd/leadership/session/clear-ephemeral-team-context", async route => {
          clears++;
          await route.fulfill({ json: { ok: true } });
        });
        page.once("dialog", dialog => dialog.accept(title));
        await page.getByRole("button", { name: "Save to library" }).click();
        await expect(page.getByRole("button", { name: title })).toBeVisible();
        await expect(page.getByText("How can I help you lead today?")).toBeVisible();
        await page.getByRole("button", { name: title }).click();
        await expect(page.getByRole("log", { name: "Ask Shepherd conversation" })).toContainText("Weekly expansion review");
        await page.getByRole("button", { name: "New chat", exact: true }).click();
        await expect(page.getByText("How can I help you lead today?")).toBeVisible();
        expect(clears).toBe(2);
      }
    } finally { await context.close(); }
  }
  for (const entry of [
    { user: E2E_USERS.stranger, department: "leadership", status: 403 },
    { user: THEME_QA_LEADER, department: "worship", status: 200 },
  ]) {
    const context = await browser.newContext();
    try {
      expect((await context.request.post("/api/auth", { data: { action: "signin", email: entry.user.email, password: entry.user.password } })).ok()).toBeTruthy();
      expect((await context.request.get(base + "/" + entry.department + "/session")).status()).toBe(entry.status);
    } finally { await context.close(); }
  }
});


test("Choir Schedule renders published set lists for a signed-in member with no assignments", async ({ browser }) => {
  test.setTimeout(150_000);
  const artifacts = path.join(ARTIFACTS, "choir-schedule-setlists");
  mkdirSync(artifacts, { recursive: true });
  // Existing isolated theme fixture: choir member/leader, one published service
  // on December 13, 2026 with a song but no assigned team. No writes or sends.
  for (const view of [
    { name: "phone-light", width: 390, height: 844, theme: "light" },
    { name: "phone-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      await signIn(page);
      const calendar = await page.request.get("/api/groups/choir-calendar?groupId=group-choir");
      expect(calendar.status()).toBe(200);
      const { payload } = await calendar.json();
      expect(payload.events).toEqual(expect.arrayContaining([expect.objectContaining({
        sourceType: "worship-plan", category: "service", serviceDate: "2026-12-13", serviceTime: "10:00",
        songTitles: ["Synthetic song"], songLeaderNames: ["Synthetic Song Leader"], personalRoleLabel: null,
      })]));
      await page.clock.setFixedTime(new Date("2026-12-12T19:00:00Z"));
      await page.goto("/groups/group-choir/my-schedule", { waitUntil: "domcontentloaded" });
      const lists = page.getByRole("region", { name: "All set lists" });
      const publishedCard = lists.locator("details").filter({ has: page.locator('time[datetime="2026-12-13"]') });
      await expect(publishedCard.locator("summary")).toBeVisible({ timeout: 30_000 });
      await expect(lists.getByText("Synthetic song", { exact: true })).toBeHidden();
      await publishedCard.locator("summary").click();
      await expect(publishedCard).toHaveAttribute("open", "");
      await expect(lists.getByText("Synthetic song", { exact: true })).toBeVisible();
      await expect(lists.getByText("Led by Synthetic Song Leader", { exact: true })).toBeVisible();
      await expect(page).toHaveURL(/\/groups\/group-choir\/my-schedule$/);
      await expect(lists.getByLabel("Month", { exact: true })).toHaveValue("upcoming");
      const dateTile = lists.locator('time[datetime="2026-12-13"]');
      await expect(dateTile).toBeVisible();
      await expect(dateTile).toHaveCSS("flex-direction", "column");
      await expect(dateTile).toHaveCSS("border-radius", "12px");
      expect(await dateTile.evaluate(el => {
        const parts = Array.from(el.children).map(child => child.getBoundingClientRect());
        return parts.length === 3 && parts[0].bottom <= parts[1].top && parts[1].bottom <= parts[2].top;
      })).toBeTruthy();
      await expect(lists.getByRole("link", { name: /Open set list & practice/ })).toHaveAttribute("href", "/worship/service?date=2026-12-13&time=10%3A00");
      await publishedCard.locator("summary").press("Enter");
      await expect(lists.getByText("Synthetic song", { exact: true })).toBeHidden();
      await publishedCard.locator("summary").press("Enter");
      await expect(lists.getByText("Synthetic song", { exact: true })).toBeVisible();
      await expect(page.getByText("You have no upcoming worship assignments.", { exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "My Schedule", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: /My assignments/ })).toHaveAttribute("href", "#my-worship-assignments");
      if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      await lists.getByLabel("Month", { exact: true }).selectOption("all");
      await expect(lists.getByRole("heading", { name: "December 2026", exact: true })).toBeVisible();
      await expect(lists.getByText("Synthetic song", { exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => document.fonts.ready);
      await lists.getByRole("heading", { name: "All set lists" }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(artifacts, view.name + "-schedule.png"), fullPage: true });
      if (view.name === "phone-light") {
        await page.clock.setFixedTime(new Date("2026-12-22T19:00:00Z"));
        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(lists.getByText("No upcoming published set lists.", { exact: true })).toBeVisible({ timeout: 30_000 });
        await expect(lists.getByText("Synthetic song", { exact: true })).toHaveCount(0);
        await lists.getByLabel("Month", { exact: true }).selectOption("all");
        await publishedCard.locator("summary").click();
        await expect(lists.getByText("Synthetic song", { exact: true })).toBeVisible();
        // Real published plan stays in history; simulate the synced upcoming slots
        // returned by the same calendar endpoint used by the planner.
        const pendingService = {
          id: "group-event-group-schedule-group-choir-fixture", sourceType: "group-event",
          sourceId: "group-schedule-group-choir-fixture", category: "service",
          title: "Synthetic January service", dateKey: "2027-01-03", timeLabel: "10:00 AM",
          serviceLeaders: [{ name: "Synthetic Praise Leader", role: "Praise" }, { name: "Synthetic Worship Leader", role: "Worship" }],
          location: "Fixture church", startsAtMs: Date.parse("2027-01-03T17:00:00Z"),
          detailHref: "/groups/group-choir?calendar=1&event=group-schedule-group-choir-fixture",
        };
        await page.route("**/api/groups/choir-calendar?groupId=group-choir", async route => {
          await route.fulfill({ json: { payload: { ...payload, events: [...payload.events, pendingService] } } });
        });
        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(lists.getByText("Synthetic January service", { exact: true })).toBeVisible({ timeout: 30_000 });
        await expect(lists.getByText("Set list not yet published.", { exact: true })).toBeVisible();
        await expect(lists.getByText("Synthetic song", { exact: true })).toHaveCount(0);
        const pendingCard = lists.locator("details").filter({ hasText: "Synthetic January service" });
        await expect(pendingCard.getByText("Synthetic Praise Leader", { exact: true })).toBeHidden();
        await pendingCard.locator("summary").click();
        await expect(pendingCard.getByText("Synthetic Praise Leader", { exact: true })).toBeVisible();
        await expect(pendingCard.getByText("Synthetic Worship Leader", { exact: true })).toBeVisible();
        await expect(pendingCard.getByText("Songs will appear once the set list is published.", { exact: true })).toBeVisible();
        await expect(page).toHaveURL(/\/groups\/group-choir\/my-schedule$/);
        await pendingCard.locator("summary").click();
        await expect(pendingCard.getByText("Synthetic Praise Leader", { exact: true })).toBeHidden();
        await lists.getByLabel("Month", { exact: true }).selectOption("2027-01");
        await expect(lists.getByText("Synthetic January service", { exact: true })).toBeVisible();
        await pendingCard.locator("summary").click();
        await expect(pendingCard.getByText("Synthetic Praise Leader", { exact: true })).toBeVisible();
        await page.screenshot({ path: path.join(artifacts, "phone-light-upcoming-service.png"), fullPage: true });
        await page.unroute("**/api/groups/choir-calendar?groupId=group-choir");
        await page.goto("/groups/group-choir/calendar", { waitUntil: "domcontentloaded" });
        const monthly = page.getByRole("region", { name: "Monthly schedule" });
        await expect(monthly.getByText("No upcoming set lists for this period.", { exact: true })).toBeVisible({ timeout: 30_000 });
        await expect(monthly.getByText("Synthetic song", { exact: true })).toHaveCount(0);
        // The server-rendered button can be visible before React hydration; wait for the actual toggle state.
        const historyToggle = page.getByRole("button", { name: /^(Show|Hide) past set lists$/ });
        await expect(async () => {
          if (await historyToggle.getAttribute("aria-pressed") === "false") await historyToggle.click();
          await expect(historyToggle).toHaveAttribute("aria-pressed", "true", { timeout: 1500 });
        }).toPass({ timeout: 15_000 });
        await expect(monthly.getByText("Synthetic song", { exact: true })).toBeVisible();
      }
    } finally {
      await context.close();
    }
  }
});


test("My Shortcuts pin on mobile, persist in another session, and enforce membership", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Writes only to isolated synthetic preference storage");
  test.setTimeout(210_000);
  const artifacts = path.join(ARTIFACTS, "my-home-shortcuts");
  mkdirSync(artifacts, { recursive: true });
  const api = "/api/home/shortcuts";
  const schedule = "/groups/group-choir/my-schedule";
  const anonymous = await browser.newContext();
  try { expect((await anonymous.request.get(api)).status()).toBe(401); }
  finally { await anonymous.close(); }

  const phone = await browser.newContext({ viewport: { width: 320, height: 720 } });
  try {
    await phone.addInitScript(() => {
      if (!localStorage.getItem("shanah-app-theme")) localStorage.setItem("shanah-app-theme", "light");
    });
    const page = await phone.newPage();
    await signIn(page);
    const initial = await page.request.get(api);
    expect(initial.status()).toBe(200);
    const options = (await initial.json()).options;
    expect(options).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: "/groups/group-choir" }),
      expect.objectContaining({ path: schedule }),
    ]));
    expect((await page.request.post(api, { data: { action: "unpin", path: schedule } })).status()).toBe(200);
    expect((await page.request.post(api, { headers: { origin: "https://unrelated.example" }, data: { action: "pin", path: schedule } })).status()).toBe(403);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const shortcuts = page.getByTestId("my-home-shortcuts");
    await expect(shortcuts.getByRole("heading", { name: "My Shortcuts" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("region", { name: "Quick access" })).toBeVisible();
    await shortcuts.getByRole("button", { name: "Edit shortcuts" }).click();
    await shortcuts.getByRole("searchbox", { name: "Find a shortcut" }).fill("My Choir Schedule");
    const pinResponse = page.waitForResponse(response => response.url().endsWith(api) && response.request().method() === "POST" && response.request().postDataJSON()?.action === "pin");
    await shortcuts.getByRole("button", { name: "Pin My Choir Schedule", exact: true }).click();
    const saved = await pinResponse;
    expect(saved.status(), await saved.text()).toBe(200);
    await expect(shortcuts.getByRole("button", { name: "Unpin My Choir Schedule", exact: true })).toHaveAttribute("aria-pressed", "true");
    await shortcuts.getByRole("button", { name: "Done", exact: true }).click();
    const link = shortcuts.locator('a[href="' + schedule + '"]');
    await expect(link).toBeVisible();
    expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    const grid = shortcuts.getByTestId("home-shortcuts-grid");
    const columns = () => grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
    expect(await columns()).toBe(1); // narrow phones preserve complete readable shortcut labels
    await page.evaluate(() => document.fonts.ready);
    const pinnedTilePhoneLight = shortcuts.locator('a[href="' + schedule + '"]');
    await expect(pinnedTilePhoneLight.locator(":scope > span").first()).toHaveCSS("background-color", "rgb(197, 164, 109)");
    await expect(pinnedTilePhoneLight.locator('[aria-label="Pinned"]')).toHaveCSS("color", "rgb(114, 85, 46)");
    await shortcuts.screenshot({ path: path.join(artifacts, "phone-light.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(columns).toBe(2);
    await page.evaluate(() => localStorage.setItem("shanah-app-theme", "dark"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(link).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("region", { name: "Quick access" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    await page.evaluate(() => document.fonts.ready);
    const pinnedTilePhoneDark = shortcuts.locator('a[href="' + schedule + '"]');
    await expect(pinnedTilePhoneDark.locator(":scope > span").first()).toHaveCSS("background-color", "rgb(197, 164, 109)");
    await expect(pinnedTilePhoneDark.locator('[aria-label="Pinned"]')).toHaveCSS("color", "rgb(197, 164, 109)");
    await shortcuts.screenshot({ path: path.join(artifacts, "phone-dark.png") });
    await page.screenshot({ path: path.join(artifacts, "phone-dark-home.png"), fullPage: true });
    await link.click();
    await expect(page).toHaveURL(/\/groups\/group-choir\/my-schedule$/);
    expect((await page.request.post(api, { data: { action: "pin", path: "https://example.com" } })).status()).toBe(400);
    expect((await page.request.post(api, { data: { action: "visit", path: "/give" } })).status()).toBe(403);
  } finally { await phone.close(); }

  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    await desktop.addInitScript(() => {
      if (!localStorage.getItem("shanah-app-theme")) localStorage.setItem("shanah-app-theme", "dark");
    });
    const page = await desktop.newPage();
    await signIn(page);
    const persisted = await page.request.get(api);
    expect(persisted.status()).toBe(200);
    expect((await persisted.json()).pinned).toEqual(expect.arrayContaining([expect.objectContaining({ path: schedule })]));
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const shortcuts = page.getByTestId("my-home-shortcuts");
    await expect(shortcuts.locator('a[href="' + schedule + '"]')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.evaluate(() => document.fonts.ready);
    const pinnedTileDesktopDark = shortcuts.locator('a[href="' + schedule + '"]');
    await expect(pinnedTileDesktopDark.locator(":scope > span").first()).toHaveCSS("background-color", "rgb(197, 164, 109)");
    await expect(pinnedTileDesktopDark.locator('[aria-label="Pinned"]')).toHaveCSS("color", "rgb(197, 164, 109)");
    await shortcuts.screenshot({ path: path.join(artifacts, "desktop-dark.png") });
    await page.screenshot({ path: path.join(artifacts, "desktop-dark-home.png"), fullPage: true });
    await page.evaluate(() => localStorage.setItem("shanah-app-theme", "light"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await expect(shortcuts.locator('a[href="' + schedule + '"]')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("region", { name: "Quick access" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    await page.evaluate(() => document.fonts.ready);
    const pinnedTileDesktopLight = shortcuts.locator('a[href="' + schedule + '"]');
    await expect(pinnedTileDesktopLight.locator(":scope > span").first()).toHaveCSS("background-color", "rgb(197, 164, 109)");
    await expect(pinnedTileDesktopLight.locator('[aria-label="Pinned"]')).toHaveCSS("color", "rgb(114, 85, 46)");
    await shortcuts.screenshot({ path: path.join(artifacts, "desktop-light.png") });
    await page.screenshot({ path: path.join(artifacts, "desktop-light-home.png"), fullPage: true });
    await shortcuts.getByRole("button", { name: "Edit shortcuts" }).click();
    await shortcuts.getByRole("searchbox", { name: "Find a shortcut" }).fill("My Choir Schedule");
    await shortcuts.getByRole("button", { name: "Unpin My Choir Schedule", exact: true }).click();
    await expect(shortcuts.getByRole("button", { name: "Pin My Choir Schedule", exact: true })).toHaveAttribute("aria-pressed", "false");
  } finally { await desktop.close(); }

  const outsider = await browser.newContext();
  try {
    const user = E2E_USERS.stranger;
    expect((await outsider.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
    const response = await outsider.request.get(api);
    expect(response.status()).toBe(200);
    const view = await response.json();
    expect(view.options.some((item: {path: string}) => item.path === schedule)).toBe(false);
    expect((await outsider.request.post(api, { data: { action: "pin", path: schedule } })).status()).toBe(403);
  } finally { await outsider.close(); }
});


test("Covenant shared roster keeps pending commitments private and renders in both themes", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Isolated synthetic Finance fixtures only");
  test.setTimeout(180_000);
  const api = "/api/finance/covenant?view=partners&period=2026-12";
  const anonymous = await browser.newContext();
  try { expect((await anonymous.request.get(api)).status()).toBe(401); }
  finally { await anonymous.close(); }

  const ordinary = await browser.newContext();
  try {
    const user = E2E_USERS.stranger;
    expect((await ordinary.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
    expect((await ordinary.request.get(api)).status()).toBe(403);
  } finally { await ordinary.close(); }

  const finance = await browser.newContext();
  try {
    expect((await finance.request.post("/api/auth", { data: { action: "signin", email: THEME_QA_FINANCE_ADMIN.email, password: THEME_QA_FINANCE_ADMIN.password } })).ok()).toBeTruthy();
    const response = await finance.request.get(api);
    expect(response.status(), await response.text()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    const body = await response.json();
    expect(body.partners.map((row: { userId: string }) => row.userId)).toEqual([E2E_USERS.partnerA.id]);
    expect(body.pendingCommitments.map((row: { id: string }) => row.id)).toEqual([E2E_USERS.counselor.id]);
    expect(body.canEnroll).toBe(true);
    expect(body.pendingCommitments[0]).not.toHaveProperty("commitmentCents");
    expect(body.pendingCommitments[0]).not.toHaveProperty("allocations");
    expect((await (await finance.request.get(api)).json()).pendingCommitments).toEqual(body.pendingCommitments);
  } finally { await finance.close(); }

  const artifacts = path.join(ARTIFACTS, "covenant-shared-roster");
  mkdirSync(artifacts, { recursive: true });
  for (const view of [
    { name: "phone-light", width: 390, height: 844, theme: "light" },
    { name: "phone-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const page = await context.newPage();
      await page.goto("/finance/covenant?sample=1&tab=partners", { waitUntil: "domcontentloaded" });
      const pending = page.getByLabel("Group members pending commitment");
      await expect(pending.getByText("Sample Group Member", { exact: true })).toBeVisible();
      await expect(pending.getByText("Group member · Pending commitment")).toBeVisible();
      await expect(pending.getByText("$250.00")).toHaveCount(0);
      if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      // Wait for the sample-only toast to dismiss via its client effect, then reveal the actual roster row.
      await expect(page.getByText("Sample preview. Nothing here is a real partnership.", { exact: true })).toBeHidden({ timeout: 20_000 });
      const confirm = pending.getByRole("button", { name: "Confirm commitment", exact: true });
      await pending.evaluate(el => el.scrollIntoView({ block: "center", inline: "nearest" }));
      await expect(confirm).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: path.join(artifacts, view.name + ".png"), fullPage: true });
      await pending.screenshot({ path: path.join(artifacts, view.name + "-pending.png") });
      // The sample list is server-rendered; wait for the real client transition rather than treating visibility as hydration.
      const selected = page.locator(".fin-member-card").filter({ has: page.getByRole("button", { name: "Change member", exact: true }) });
      await expect(async () => {
        if (await confirm.isVisible()) await confirm.click();
        await expect(selected).toBeVisible({ timeout: 2000 });
      }).toPass({ timeout: 20_000 });
      await expect(pending).toHaveCount(0);
      await expect(selected.getByText("Sample Group Member", { exact: true })).toBeVisible();
      await expect(selected.getByText("pending@example.com", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      const commitment = page.getByLabel("Monthly commitment (minimum $250)");
      await expect(commitment).toHaveValue("");
      // Use a temporary sample-only value to inspect the consent/preferences step, never activate.
      await commitment.fill("250");
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(page.getByLabel("Preferred channel")).toHaveValue("none");
      await expect(page.getByLabel("They agree to receive partnership texts")).not.toBeChecked();
      await expect(page.getByLabel("Invite them to the private Covenant Partners family")).not.toBeChecked();
      // No activation, gift, or notification is sent.
    } finally { await context.close(); }
  }
});


test("Ask Shepherd app guide answers real synthetic requests without an AI provider and respects workspace access", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Isolated synthetic Ask Shepherd only");
  test.setTimeout(180_000);
  const api = "/api/leadership/ask-shepherd/leadership/chat";
  const unsigned = await browser.newContext();
  try {
    expect((await unsigned.request.post(api, { data: { message: "How do I edit My Shortcuts?", category: "app-guide" } })).status()).toBe(401);
  } finally { await unsigned.close(); }
  const ordinary = await browser.newContext();
  try {
    const user = E2E_USERS.partnerB;
    expect((await ordinary.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
    const response = await ordinary.request.post(api, { data: { message: "How do I enroll someone as a Covenant Partner?", category: "app-guide", ephemeralHistory: [] } });
    expect(response.status()).toBe(200);
    const { assistantMessage } = await response.json();
    expect(assistantMessage).toContain("additional workspace permission");
    expect(assistantMessage).not.toContain("Confirm commitment");
    expect(assistantMessage).not.toContain("/finance/");
  } finally { await ordinary.close(); }

  const artifacts = path.join(ARTIFACTS, "ask-shepherd-app-guide");
  mkdirSync(artifacts, { recursive: true });
  for (const view of [
    { name: "phone-light", width: 390, height: 844, theme: "light" },
    { name: "phone-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      const user = E2E_USERS.partnerB;
      expect((await context.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
      const page = await context.newPage();
      await page.goto("/leadership/ask-shepherd", { waitUntil: "domcontentloaded" });
      await expect(page.getByLabel("Topic")).toBeVisible();
      await page.getByLabel("Topic").selectOption("app-guide");
      await page.getByRole("textbox", { name: "Your question" }).fill("How do I edit My Shortcuts?");
      await page.getByRole("button", { name: "Send", exact: true }).click();
      const answer = page.getByTestId("shepherd-latest-answer");
      await expect(answer).toContainText("Personalize My Shortcuts", { timeout: 30000 });
      await expect(answer).toContainText("Edit shortcuts");
      await expect(answer.getByRole("list").getByRole("listitem")).toHaveCount(4);
      await expect(answer.getByRole("link", { name: "Open Member app" })).toHaveAttribute("href", "/");
      if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => document.fonts.ready);
      await answer.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(artifacts, view.name + ".png"), fullPage: true });
      await answer.screenshot({ path: path.join(artifacts, view.name + "-answer.png") });
    } finally { await context.close(); }
  }
});


test("Finance team only app guide uses delegated role and cannot access leadership or private finance tasks", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Isolated synthetic Ask Shepherd only");
  test.setTimeout(180_000);
  const base = "/api/leadership/ask-shepherd/finance-guide";
  const user = THEME_QA_FINANCE_GUIDE_COUNTER;
  const denied = await browser.newContext();
  try {
    const ordinary = E2E_USERS.stranger;
    expect((await denied.request.post("/api/auth", { data: { action: "signin", email: ordinary.email, password: ordinary.password } })).ok()).toBeTruthy();
    expect((await denied.request.get(base + "/session")).status()).toBe(403);
  } finally { await denied.close(); }
  for (const question of ["How do I enroll someone as a Covenant Partner?", "How do I edit My Shortcuts?", "Help me lead my ministry"]) {
    const context = await browser.newContext();
    try {
      expect((await context.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
      expect((await context.request.get("/api/leadership/ask-shepherd/leadership/session")).status()).toBe(403);
      expect((await context.request.get("/api/leadership/ask-shepherd/worship/session")).status()).toBe(403);
      const session = await context.request.get(base + "/session");
      expect(session.status(), await session.text()).toBe(200);
      expect((await session.json()).categories).toEqual([{ id: "app-guide", label: "App guide" }]);
      const response = await context.request.post(base + "/chat", { data: { category: "general", message: question, ephemeralHistory: [] } });
      expect(response.status(), await response.text()).toBe(200);
      const body = await response.json();
      expect(body.assistantMessage).not.toMatch(/Confirm commitment|Edit shortcuts|Open Member app/);
      expect(body.assistantMessage).toMatch(/additional workspace permission|Finance app guide/);
    } finally { await context.close(); }
  }
  const artifacts = path.join(ARTIFACTS, "ask-shepherd-finance-guide");
  mkdirSync(artifacts, { recursive: true });
  for (const view of [
    { name: "phone-light", width: 390, height: 844, theme: "light" },
    { name: "phone-dark", width: 390, height: 844, theme: "dark" },
    { name: "desktop-light", width: 1280, height: 900, theme: "light" },
    { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
  ]) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height } });
    try {
      await context.addInitScript(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      expect((await context.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
      const page = await context.newPage();
      await page.goto("/leadership/ask-shepherd", { waitUntil: "domcontentloaded" });
      await expect(page.getByText("Private help for your Finance Team role")).toBeVisible();
      await expect(page.getByLabel("Topic")).toHaveValue("app-guide");
      await expect(page.getByRole("button", { name: "Plan ministry growth" })).toHaveCount(0);
      await expect(page.getByText("AI guidance is temporarily unavailable", { exact: false })).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      await page.screenshot({ path: path.join(artifacts, view.name + ".png"), fullPage: true });
      await page.getByRole("textbox", { name: "Your question" }).fill("How do I submit a Sunday count?");
      await page.getByRole("button", { name: "Send", exact: true }).click();
      const answer = page.getByTestId("shepherd-latest-answer");
      await expect(answer).toContainText("Submit count", { timeout: 30000 });
      await expect(answer.getByRole("link", { name: "Open Finance" })).toHaveAttribute("href", "/finance/count");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await answer.scrollIntoViewIfNeeded();
      await answer.screenshot({ path: path.join(artifacts, view.name + "-answer.png") });
    } finally { await context.close(); }
  }
});


test("Senior Pastor homepage stays compact without changing department access", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Isolated synthetic assignment fixtures only");
  test.setTimeout(360_000);
  const groupsPath = path.join(E2E_DATA, "groups.json");
  const rolesPath = path.join(E2E_DATA, "pastoral-roles.json");
  const originalGroups = readFileSync(groupsPath);
  const originalRoles = readFileSync(rolesPath);
  const owner = THEME_QA_LEADER;
  const groups = JSON.parse(originalGroups.toString("utf8")) as Array<{ id: string; memberIds: string[]; adminIds: string[] }>;
  const men = "/leadership/vision/workspaces?group=group-men-legacy";
  const review = "/leadership/vision/access-review";
  for (const id of ["group-men-legacy", "group-young-adults", "group-prayer", "group-ushering"]) {
    const group = groups.find(g => g.id === id);
    if (!group) throw new Error("Missing synthetic group " + id);
    group.memberIds = [...new Set([...group.memberIds, owner.id])];
    group.adminIds = [...new Set([...group.adminIds, owner.id])];
    if (id === "group-men-legacy") {
      group.memberIds = [...new Set([...group.memberIds, THEME_QA_WORKSPACE_LEADER.id])];
      group.adminIds = [owner.id, THEME_QA_WORKSPACE_LEADER.id];
    }
  }
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const other = await browser.newContext();
  try {
    writeFileSync(groupsPath, JSON.stringify(groups, null, 2));
    writeFileSync(rolesPath, JSON.stringify({ seniorPastorUserId: owner.id, associatePastorUserId: null }));
    const auth = await context.request.post("/api/auth", { data: { action: "signin", email: owner.email, password: owner.password } });
    expect(auth.ok()).toBeTruthy();
    const beforeGroups = readFileSync(groupsPath);
    const beforeRoles = readFileSync(rolesPath);
    const response = await context.request.get("/api/home/workspaces");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("private");
    expect(response.headers()["cache-control"]).toContain("no-store");
    const { workspaces } = await response.json();
    expect(workspaces.slice(0, 2).map((item: { path: string }) => item.path)).toEqual(["/leadership/vision/workspaces", "/admin"]);
    expect(workspaces.find((item: { path: string }) => item.path === men)?.section).toBe("departments");
    expect(workspaces.find((item: { path: string }) => item.path === review)?.section).toBe("departments");
    expect(workspaces.some((item: { path: string }) => /group-prayer|group-ushering/.test(item.path))).toBe(false);
    expect(readFileSync(groupsPath).equals(beforeGroups)).toBe(true);
    expect(readFileSync(rolesPath).equals(beforeRoles)).toBe(true);
    const page = await context.newPage();
    const artifacts = path.join(ARTIFACTS, "senior-pastor-workspaces");
    mkdirSync(artifacts, { recursive: true });
    // Check the rendered, opaque background behind each visible label, not a palette approximation.
    const checkContrast = async (target: ReturnType<typeof page.locator>) => {
      const ratios = await target.evaluateAll(elements => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        const rgba = (value: string) => {
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = value;
          ctx.fillRect(0, 0, 1, 1);
          return Array.from(ctx.getImageData(0, 0, 1, 1).data);
        };
        const luminance = (channels: number[]) => {
          const linear = channels.slice(0, 3).map(v => {
            const s = v / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
        };
        return elements.filter(el => el.getClientRects().length > 0).map(el => {
          const foreground = rgba(getComputedStyle(el).color);
          let ancestor: Element | null = el;
          while (ancestor) {
            const background = rgba(getComputedStyle(ancestor).backgroundColor);
            if (background[3] === 255) {
              const a = luminance(foreground), b = luminance(background);
              return { label: el.textContent, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
            }
            if (background[3] !== 0) break;
            ancestor = ancestor.parentElement;
          }
          return { label: el.textContent, ratio: 0 };
        });
      });
      expect(ratios.length).toBeGreaterThan(0);
      for (const { label, ratio } of ratios) expect(ratio, `Rendered contrast: ${label}`).toBeGreaterThanOrEqual(4.5);
    };
    for (const view of [
      { name: "phone-light", width: 390, height: 844, theme: "light" },
      { name: "phone-dark", width: 390, height: 844, theme: "dark" },
      { name: "desktop-light", width: 1280, height: 900, theme: "light" },
      { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
    ]) {
      await page.setViewportSize({ width: view.width, height: view.height });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.evaluate(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
      await page.reload({ waitUntil: "domcontentloaded" });
      const section = page.getByTestId("my-home-workspaces");
      await expect(section.getByRole("link", { name: /Senior Pastor Workspace/ })).toBeVisible({ timeout: 30_000 });
      await expect(section.getByRole("link", { name: /Administration/ })).toBeVisible();
      await expect(page.getByTestId("my-home-shortcuts")).toBeVisible();
      await expect(section.locator("details")).not.toHaveAttribute("open", "");
      await expect(section.locator('a[href="' + men + '"]')).not.toBeVisible();
      if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
      else await expect(page.locator("html")).not.toHaveClass(/dark/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await page.evaluate(() => document.fonts.ready);
      await section.screenshot({ path: path.join(artifacts, view.name + "-collapsed.png") });
      await section.locator("summary").click();
      await expect(section.locator('a[href="' + men + '"]')).toBeVisible();
      await checkContrast(section.locator("a span.min-w-0 > span, summary span.min-w-0 > span"));
      await section.screenshot({ path: path.join(artifacts, view.name + "-expanded.png") });
      await section.locator('a[href="' + review + '"]').click();
      await expect(page).toHaveURL(url => url.pathname === review, { timeout: 30_000 });
      await expect(page.getByRole("heading", { name: "Leadership access review" })).toBeVisible({ timeout: 30_000 });
      const assignments = page.getByRole("region", { name: "My official ministry leadership roles" });
      await expect(assignments.getByText("Men of Legacy", { exact: true })).toBeVisible();
      await expect(assignments.getByText(/Primary leader · 1 other primary leader/).first()).toBeVisible();
      await expect(page.getByText("Admin Group access", { exact: true })).toBeVisible();
      await expect(page.getByText("This screen is read-only.", { exact: false })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await checkContrast(page.locator(".dw-panel .dw-status, .dw-panel .dw-action, .dw-panel .dw-muted, .dw-panel .dw-note"));
      await page.screenshot({ path: path.join(artifacts, view.name + "-audit.png"), fullPage: true });
    }
    expect(readFileSync(groupsPath).equals(beforeGroups), "Access review must not change group roles or memberships").toBe(true);
    expect(readFileSync(rolesPath).equals(beforeRoles), "Access review must not change pastoral assignments").toBe(true);
    const page2 = await context.newPage();
    await page2.goto("/", { waitUntil: "domcontentloaded" });
    await page2.getByTestId("my-home-workspaces").getByRole("link", { name: /Administration/ }).click();
    await expect(page2).toHaveURL(url => url.pathname === "/admin", { timeout: 30_000 });
    await expect(page2.getByRole("heading", { name: "Church operations portal" })).toBeVisible({ timeout: 30_000 });
    await page2.goto("/", { waitUntil: "domcontentloaded" });
    await page2.getByTestId("my-home-workspaces").getByRole("link", { name: /Senior Pastor Workspace/ }).click();
    await expect(page2).toHaveURL(url => url.pathname === "/leadership/vision/workspaces", { timeout: 30_000 });
    await expect(page2.getByRole("region", { name: "Executive workspace summary" })).toBeVisible({ timeout: 30_000 });
    await page2.goto("/", { waitUntil: "domcontentloaded" });
    const section2 = page2.getByTestId("my-home-workspaces");
    await section2.locator("summary").click({ timeout: 30_000 });
    await section2.locator('a[href="' + men + '"]').click();
    await expect(page2).toHaveURL(url => url.pathname + url.search === men, { timeout: 30_000 });
    await expect(page2.getByRole("heading", { name: "Men of Legacy", exact: true })).toBeVisible({ timeout: 30_000 });
    const anonymous = await other.newPage();
    await anonymous.goto(review, { waitUntil: "domcontentloaded" });
    await expect(anonymous).toHaveURL(/\/sign-in(?:\?|$)/, { timeout: 30_000 });
    const user = THEME_QA_WORKSPACE_LEADER;
    expect((await other.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
    await anonymous.goto(review, { waitUntil: "domcontentloaded" });
    await expect(anonymous.getByRole("heading", { name: "Leadership access review" })).toHaveCount(0);
    await expect(anonymous.getByRole("region", { name: "My official ministry leadership roles" })).toHaveCount(0);
    const regular = await other.request.get("/api/home/workspaces");
    expect(regular.status()).toBe(200);
    expect(regular.headers()["cache-control"]).toContain("private");
    expect(regular.headers()["cache-control"]).toContain("no-store");
    expect((await regular.json()).workspaces.some((item: { section?: string; path: string }) => item.section || item.path === review)).toBe(false);
  } finally {
    try {
      await Promise.all([context.close(), other.close()]);
    } finally {
      writeFileSync(groupsPath, originalGroups);
      writeFileSync(rolesPath, originalRoles);
    }
  }
});


test("My Workspaces is read-only and limited to current leader assignments and delegated Finance roles", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Isolated synthetic workspace fixtures only");
  test.setTimeout(480_000);
  const api = "/api/home/workspaces";
  const groupWorkspace = (id: string) => "/leadership/vision/workspaces?group=" + id;
  const men = groupWorkspace("group-men-legacy");
  const anonymous = await browser.newContext();
  try {
    const anonymousPage = await anonymous.newPage();
    await anonymousPage.goto(men, { waitUntil: "domcontentloaded" });
    await expect(anonymousPage).toHaveURL(/\/sign-in(?:\?|$)/, { timeout: 30_000 });
    await expect(anonymousPage.getByRole("region", { name: "Ministry tools" })).toHaveCount(0);
    const response = await anonymous.request.get(api);
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toContain("private");
    expect(response.headers()["cache-control"]).toContain("no-store");
    // GET must reject an expired synthetic session without cleaning it up.
    const sessionsPath = path.join(E2E_DATA, "sessions.json");
    const original = readFileSync(sessionsPath);
    const token = "synthetic-expired-workspaces-session";
    const sessions = JSON.parse(original.toString("utf8"));
    const changed = Buffer.from(JSON.stringify([...sessions, {
      token, userId: E2E_USERS.stranger.id, expiresAt: "2000-01-01T00:00:00.000Z",
    }], null, 2));
    try {
      writeFileSync(sessionsPath, changed);
      expect((await anonymous.request.get(api, { headers: { Cookie: "shanah_session=" + token } })).status()).toBe(401);
      expect(readFileSync(sessionsPath).equals(changed), "Workspace GET must not delete expired sessions").toBe(true);
    } finally { writeFileSync(sessionsPath, original); }
  } finally { await anonymous.close(); }

  const ordinary = await browser.newContext();
  try {
    const user = E2E_USERS.stranger;
    expect((await ordinary.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } })).ok()).toBeTruthy();
    // Legacy helpers normally repair seeded groups on reads; the workspace
    // endpoint must not. Deliberately make an unassigned seed stale; restore
    // exact synthetic records before taking homepage screenshots.
    const groupsPath = path.join(E2E_DATA, "groups.json");
    const rolesPath = path.join(E2E_DATA, "pastoral-roles.json");
    const originalGroups = readFileSync(groupsPath);
    const originalRoles = readFileSync(rolesPath);
    const groups = JSON.parse(originalGroups.toString("utf8")) as Array<{ id: string; description: string }>;
    const choir = groups.find(group => group.id === "group-choir");
    if (!choir) throw new Error("Synthetic choir group missing.");
    choir.description = "Synthetic stale seed description";
    const changedGroups = Buffer.from(JSON.stringify(groups, null, 2));
    const emptyRoles = Buffer.from(JSON.stringify({ seniorPastorUserId: null, associatePastorUserId: null }));
    const response = await (async () => {
      try {
        writeFileSync(groupsPath, changedGroups);
        writeFileSync(rolesPath, emptyRoles);
        const read = await ordinary.request.get(api);
        expect(readFileSync(groupsPath).equals(changedGroups), "Workspace GET must not repair groups or grant bootstrap roles").toBe(true);
        expect(readFileSync(rolesPath).equals(emptyRoles), "Workspace GET must not initialize pastoral assignments").toBe(true);
        return read;
      } finally {
        writeFileSync(groupsPath, originalGroups);
        writeFileSync(rolesPath, originalRoles);
      }
    })();
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect((await response.json()).workspaces).toEqual([]);
    const page = await ordinary.newPage();
    const loaded = page.waitForResponse(response => response.url().endsWith(api));
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await loaded;
    await expect(page.getByTestId("my-home-workspaces")).toHaveCount(0);
    await expect(page.getByTestId("my-home-shortcuts")).toBeVisible({ timeout: 30_000 });
    await page.goto(men, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Men of Legacy", exact: true })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Ministry tools" })).toHaveCount(0);
  } finally { await ordinary.close(); }

  const artifacts = path.join(ARTIFACTS, "my-home-workspaces");
  mkdirSync(artifacts, { recursive: true });
  for (const fixture of [
    { name: "leader", user: THEME_QA_WORKSPACE_LEADER, paths: ["/worship", groupWorkspace("group-young-adults"), men, groupWorkspace("group-teens"), "/leadership/vision/workspaces", "/leadership/ask-shepherd"] },
    { name: "finance", user: THEME_QA_FINANCE_GUIDE_COUNTER, paths: ["/finance", "/leadership/ask-shepherd"] },
  ]) {
    // One isolated sign-in per actor, not one per screenshot. Avoid exhausting auth rate limits.
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const user = fixture.user;
      const signin = await context.request.post("/api/auth", { data: { action: "signin", email: user.email, password: user.password } });
      expect(signin.ok(), "Synthetic workspace sign-in returned " + signin.status()).toBeTruthy();
      const response = await context.request.get(api);
      expect(response.status(), await response.text()).toBe(200);
      expect(response.headers()["cache-control"]).toContain("private");
      expect(response.headers()["cache-control"]).toContain("no-store");
      const { workspaces } = await response.json();
      expect(workspaces.map((item: { path: string }) => item.path).sort()).toEqual([...fixture.paths].sort());
      for (const item of workspaces) expect(Object.keys(item).sort()).toEqual(["description", "iconPath", "label", "path"]);
      const page = await context.newPage();
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const section = page.getByTestId("my-home-workspaces");
      const departmentArtifacts = path.join(ARTIFACTS, "department-home-workspaces");
      mkdirSync(departmentArtifacts, { recursive: true });
      for (const view of [
        { name: "phone-light", width: 390, height: 844, theme: "light" },
        { name: "phone-dark", width: 390, height: 844, theme: "dark" },
        { name: "desktop-light", width: 1280, height: 900, theme: "light" },
        { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
      ]) {
        await page.setViewportSize({ width: view.width, height: view.height });
        await page.evaluate(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(section.locator("a")).toHaveCount(fixture.paths.length, { timeout: 30_000 });
        for (const href of fixture.paths) await expect(section.locator('a[href="' + href + '"]')).toBeVisible();
        await expect(page.getByTestId("my-home-shortcuts")).toBeVisible({ timeout: 30_000 });
        if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
        else await expect(page.locator("html")).not.toHaveClass(/dark/);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
        await page.evaluate(() => document.fonts.ready);
        await section.screenshot({ path: path.join(artifacts, fixture.name + "-" + view.name + ".png") });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: path.join(artifacts, fixture.name + "-" + view.name + "-home.png"), fullPage: true });
        if (fixture.name === "leader") {
          await section.locator('a[href="' + men + '"]').click();
          await expect(page).toHaveURL(url => url.pathname + url.search === men, { timeout: 30_000 });
          await expect(page.getByRole("heading", { name: "Men of Legacy", exact: true })).toBeVisible();
          await expect(page.getByRole("heading", { name: "Ministry vision & annual goals" })).toBeVisible();
          await expect(page.getByText("Synthetic monthly men's prayer", { exact: true })).toBeVisible();
          await expect(page.getByText("Synthetic other leader men's task", { exact: true })).toHaveCount(0);
          await expect(page.getByRole("heading", { name: "Quarterly performance reports" })).toBeVisible();
          await expect(page.getByRole("heading", { name: "Pastoral support requests" })).toBeVisible();
          await expect(page.getByRole("link", { name: /Open vision document/ })).toHaveAttribute("href", "/leadership/vision/theme-qa-vision-b");
          const tools = page.getByRole("region", { name: "Ministry tools" });
          await expect(tools.getByRole("link", { name: /Membership & team/ })).toHaveAttribute("href", "/groups/group-men-legacy?manage=1");
          await expect(tools.getByRole("link", { name: /Ministry reports & attendance/ })).toHaveAttribute("href", "/groups/group-men-legacy?report=1");
          await expect(tools.getByRole("link", { name: /Ministry calendar/ })).toHaveAttribute("href", "/groups/group-men-legacy?calendar=1");
          await expect(tools.getByRole("link", { name: /Ask Shepherd/ })).toBeVisible();
          if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
          else await expect(page.locator("html")).not.toHaveClass(/dark/);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({ path: path.join(departmentArtifacts, "men-" + view.name + ".png"), fullPage: true });
          await page.goto(groupWorkspace("group-teens"), { waitUntil: "domcontentloaded" });
          await expect(page.getByRole("heading", { name: "Shanah Teens", exact: true })).toBeVisible();
          await expect(page.getByText(/A 2027 ministry vision is not available to your account/)).toBeVisible();
          await expect(page.getByRole("region", { name: "Task summary" })).toHaveCount(0);
          await expect(page.getByRole("link", { name: /Open vision document/ })).toHaveCount(0);
          await expect(page.getByRole("region", { name: "Ministry tools" })).toBeVisible();
          await page.screenshot({ path: path.join(departmentArtifacts, "teens-" + view.name + ".png"), fullPage: true });
          await page.goto("/", { waitUntil: "domcontentloaded" });
        }
      }
      for (const href of fixture.paths.filter(href => href !== "/leadership/ask-shepherd")) {
        const workspaceLink = section.locator('a[href="' + href + '"]');
        await expect(workspaceLink, `Workspace link for ${href}`).toBeVisible({ timeout: 30_000 });
        await Promise.all([
          page.waitForURL(url => url.pathname + url.search === href, { timeout: 30_000, waitUntil: "domcontentloaded" }),
          workspaceLink.click(),
        ]);
        await expect(page, `Workspace destination for ${href}`).toHaveURL(url => url.pathname + url.search === href);
        if (href === "/worship") await expect(page.getByRole("heading", { name: "Worship planner" })).toBeVisible();
        if (href === "/leadership/vision/workspaces") {
          await expect(page.getByRole("heading", { name: "Ministry workspaces" })).toBeVisible();
          await expect(page.getByRole("link", { name: /Young Adults/ })).toBeVisible();
          await expect(page.getByRole("link", { name: /Men of Legacy/ })).toBeVisible();
          await expect(page.getByRole("link", { name: /Transformed Women/ })).toHaveCount(0);
        }
        if (href === men) {
          await page.waitForLoadState("load");
          const groupLink = page.getByRole("region", { name: "Ministry tools" }).getByRole("link", { name: /Ministry group/ });
          await expect(groupLink).toHaveAttribute("href", "/groups/group-men-legacy");
          await groupLink.click();
          await expect(page).toHaveURL(url => url.pathname === "/groups/group-men-legacy", { timeout: 30_000 });
          await expect(page.getByText("Men of Legacy", { exact: true }).first()).toBeVisible();
        }
        if (href === groupWorkspace("group-young-adults")) {
          await expect(page.getByRole("heading", { name: /Young Adults/ })).toBeVisible();
          await expect(page.getByRole("link", { name: /Open vision document/ })).toHaveAttribute("href", "/leadership/vision/theme-qa-vision-a");
        }
        await page.goto("/", { waitUntil: "domcontentloaded" });
      }
      for (const id of fixture.name === "leader" ? ["group-shanah-ladies", "group-kids", "group-prayer", "group-ushering", "group-admin"] : ["group-men-legacy"]) {
        await page.goto(groupWorkspace(id), { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("region", { name: "Ministry tools" })).toHaveCount(0);
        await expect(page.getByRole("link", { name: /Open vision document/ })).toHaveCount(0);
      }
      if (fixture.name === "leader") {
        // Prayer and Ushering remain ordinary group pages. No workspace even for assigned leaders.
        for (const [id, name] of [["group-prayer", "Prayer Ministry"], ["group-ushering", "Ushering Ministry"]]) {
          await page.goto("/groups/" + id, { waitUntil: "domcontentloaded" });
          await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
        }
        // The initial assertions prove the Kids training gate. Simulate completed
        // training for the exact synthetic fixture only, then restore the file.
        const readinessPath = path.join(E2E_DATA, "ministry-readiness-completions.json");
        const readinessBefore = readFileSync(readinessPath);
        const readinessRows = JSON.parse(readinessBefore.toString("utf8")) as Array<{ id: string }>;
        try {
          writeFileSync(readinessPath, JSON.stringify(readinessRows.filter(row => row.id !== "theme-qa-workspace-training-required"), null, 2));
          const ready = await context.request.get(api);
          expect(ready.status()).toBe(200);
          const readyPaths = (await ready.json()).workspaces.map((entry: { path: string }) => entry.path);
          expect(readyPaths.sort()).toEqual([...fixture.paths, "/kids-ministry"].sort());
          for (const view of [
            { name: "phone-light", width: 390, height: 844, theme: "light" },
            { name: "phone-dark", width: 390, height: 844, theme: "dark" },
            { name: "desktop-light", width: 1280, height: 900, theme: "light" },
            { name: "desktop-dark", width: 1280, height: 900, theme: "dark" },
          ]) {
            await page.setViewportSize({ width: view.width, height: view.height });
            // The authenticated client loads workspaces asynchronously. Set the
            // theme on the preceding same-origin page, then navigate only once
            // and verify the browser's actual fresh response before inspecting UI.
            await page.evaluate(theme => localStorage.setItem("shanah-app-theme", theme), view.theme);
            const freshWorkspaces = page.waitForResponse(response =>
              new URL(response.url()).pathname === api && response.request().method() === "GET",
              { timeout: 45_000 },
            );
            await page.goto("/", { waitUntil: "domcontentloaded" });
            const browserResponse = await freshWorkspaces;
            expect(browserResponse.status(), "Browser workspace API status").toBe(200);
            const browserPaths = (await browserResponse.json()).workspaces.map((entry: { path: string }) => entry.path);
            expect(browserPaths.sort()).toEqual([...readyPaths].sort());
            await expect(section.locator("a")).toHaveCount(readyPaths.length, { timeout: 30_000 });
            for (const href of readyPaths) await expect(section.locator('a[href="' + href + '"]')).toBeVisible();
            await expect(section.getByRole("link", { name: /Shanah Kids Workspace/ })).toBeVisible();
            await expect(section.getByRole("link", { name: /Shanah Teens/ })).toBeVisible();
            await expect(section.getByRole("link", { name: /Prayer Ministry|Ushering Ministry/ })).toHaveCount(0);
            if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
            else await expect(page.locator("html")).not.toHaveClass(/dark/);
            await page.evaluate(() => document.fonts.ready);
            await section.screenshot({ path: path.join(artifacts, "kids-teens-" + view.name + ".png") });
            // The isolated dev server may compile a route on first navigation.
            // Keep the real click and exact target assertion; allow compilation time.
            await page.waitForLoadState("load");
            const kidsLink = section.getByRole("link", { name: /Shanah Kids Workspace/ });
            await expect(kidsLink).toHaveAttribute("href", "/kids-ministry");
            await kidsLink.click();
            await expect(page).toHaveURL(url => url.pathname === "/kids-ministry", { timeout: 30_000 });
            await expect(page.getByRole("heading", { name: "Shanah Kids", exact: true })).toBeVisible({ timeout: 30_000 });
            if (view.theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
            else await expect(page.locator("html")).not.toHaveClass(/dark/);
            await page.evaluate(() => document.fonts.ready);
            await page.screenshot({ path: path.join(ARTIFACTS, "department-home-workspaces", "kids-" + view.name + ".png"), fullPage: true });
            await page.goto(groupWorkspace("group-kids"), { waitUntil: "domcontentloaded" });
            await expect(page.getByRole("link", { name: /Open vision document/ })).toHaveAttribute("href", "/leadership/vision/theme-qa-vision-kids");
            await page.goto(groupWorkspace("group-teens"), { waitUntil: "domcontentloaded" });
            await expect(page.getByRole("heading", { name: "Shanah Teens", exact: true })).toBeVisible();
            await expect(page.getByRole("link", { name: /Open vision document/ })).toHaveCount(0);
          }
        } finally { writeFileSync(readinessPath, readinessBefore); }
      }
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await section.getByRole("link", { name: /Ask Shepherd/ }).click();
      await expect(page).toHaveURL(/\/leadership\/ask-shepherd$/, { timeout: 30_000 });
      await expect(page.getByLabel("Topic")).toBeVisible({ timeout: 30_000 });
      if (fixture.name === "finance") await expect(page.getByText("Private help for your Finance Team role")).toBeVisible();
    } finally { await context.close(); }
  }
});


test("Men of Legacy performance targets, monthly reporting, and Senior Pastor oversight", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Isolated synthetic performance fixtures only");
  test.setTimeout(300_000);
  const artifacts = path.join(ARTIFACTS, "ministry-performance");
  mkdirSync(artifacts,{recursive:true});
  const api="/api/vision/performance";
  // Use a separate reserved synthetic client address in the isolated suite,
  // preserving real rate limiting without sharing other tests’ login bucket.
  const authHeaders={"x-forwarded-for":"192.0.2."+String(70+test.info().retry)};
  const owner=await browser.newContext({viewport:{width:390,height:844}});
  const leader=await browser.newContext({viewport:{width:390,height:844}});
  const denied=await browser.newContext();
  try {
    const anonymous=await denied.request.get(api);
    expect(anonymous.status()).toBe(401);
    expect(anonymous.headers()["cache-control"]).toContain("no-store");
    const stranger=E2E_USERS.stranger;
    expect((await denied.request.post("/api/auth",{headers:authHeaders,data:{action:"signin",email:stranger.email,password:stranger.password}})).ok()).toBeTruthy();
    expect((await denied.request.get(api)).status()).toBe(403);
    expect((await denied.request.post(api,{data:{action:"set-targets",revision:0,values:{prayerMeetings:12}}})).status()).toBe(403);
    for (const user of [THEME_QA_FINANCE_GUIDE_COUNTER, THEME_QA_FINANCE_ADMIN]) {
      expect((await denied.request.post("/api/auth", {headers:authHeaders,data:{action:"signin",email:user.email,password:user.password}})).ok()).toBeTruthy();
      expect((await denied.request.get(api)).status()).toBe(403);
      expect((await denied.request.post(api,{data:{action:"review",month:"2027-03",revision:0}})).status()).toBe(403);
    }
    // A synthetic Young Adults plan assignee with a current Young Adults role,
    // then even a synthetic Men's primary leader without a Men's plan assignment.
    const otherUser = E2E_USERS.partnerA;
    expect((await denied.request.post("/api/auth",{headers:authHeaders,data:{action:"signin",email:otherUser.email,password:otherUser.password}})).ok()).toBeTruthy();
    const groupsPath = path.join(E2E_DATA,"groups.json");
    const originalGroups=readFileSync(groupsPath);
    const groups=JSON.parse(originalGroups.toString("utf8")) as Array<{id:string;memberIds:string[];adminIds:string[];assistantAdminIds?:string[]}>;
    const young=groups.find(g=>g.id==="group-young-adults"), men=groups.find(g=>g.id==="group-men-legacy");
    if(!young||!men) throw new Error("Missing isolated ministry groups");
    const giveRole=(g:(typeof groups)[number],userId:string)=>{
      g.memberIds=[...new Set([...g.memberIds,userId])];
      g.adminIds=[...new Set([...g.adminIds,userId])];
    };
    try {
      giveRole(young,otherUser.id);
      writeFileSync(groupsPath,JSON.stringify(groups,null,2));
      expect((await denied.request.get(api)).status()).toBe(403);
      giveRole(men,otherUser.id);
      writeFileSync(groupsPath,JSON.stringify(groups,null,2));
      expect((await denied.request.get(api)).status()).toBe(403);
    } finally {writeFileSync(groupsPath,originalGroups);}
    const ownerPage=await owner.newPage();
    expect((await ownerPage.request.post('/api/auth',{headers:authHeaders,data:{action:'signin',email:THEME_QA_LEADER.email,password:THEME_QA_LEADER.password}})).ok()).toBeTruthy();
    const home=await owner.request.get("/api/home/workspaces");
    expect(home.ok()).toBeTruthy();
    expect((await home.json()).workspaces.some((row:{label:string;path:string})=>row.label==="Senior Pastor Workspace" && row.path==="/leadership/vision/workspaces")).toBeTruthy();
    await ownerPage.goto("/leadership/vision/workspaces",{waitUntil:"domcontentloaded"});
    const executive=ownerPage.getByRole("region",{name:"Executive performance"});
    await expect(executive).toBeVisible();
    await executive.getByRole("link",{name:/Men of Legacy performance & targets/}).click();
    await expect(ownerPage).toHaveURL(/\/leadership\/vision\/performance$/,{timeout:30000});
    const pastoral=ownerPage.getByRole("region",{name:"Pastoral targets"});
    await expect(pastoral).toBeVisible({timeout:30000});
    const before=await (await owner.request.get(api)).json();
    expect(before.isOwner).toBe(true);
    const month=["2027-03","2027-02","2027-01"].find(m=>!before.reports.some((r:{month:string})=>r.month===m));
    if(!month) throw new Error("No unused synthetic reporting month");
    await pastoral.getByLabel("Prayer meetings (annual)").fill("12");
    await pastoral.getByLabel("Breakfast gatherings (annual)").fill("6");
    await pastoral.getByLabel("Father\'s Day celebration weekend (annual)").fill("1");
    await pastoral.getByLabel("Average men per Sunday service (monthly)").fill("25");
    await pastoral.getByRole("button",{name:"Save pastoral targets"}).click();
    await expect(ownerPage.getByRole("status").filter({hasText:"Pastoral targets saved."})).toBeVisible({timeout:30000});
    const set=await (await owner.request.get(api)).json();
    expect(set.targets.values).toMatchObject({prayerMeetings:12,breakfastMeetings:6,fathersDayEvents:1,sundayAverage:25});
    expect(set.targets.revision).toBe(before.targets.revision+1);
    const fatherGoal=ownerPage.getByRole("region",{name:"Performance overview"}).getByRole("listitem").filter({hasText:"Father\'s Day celebration weekend"});
    await expect(fatherGoal).toContainText("Not reported / 1");
    expect((await owner.request.post(api,{data:{action:"set-targets",revision:before.targets.revision,values:{prayerMeetings:1}}})).status()).toBe(409);
    expect((await owner.request.post(api,{headers:{Origin:"https://untrusted.example"},data:{action:"set-targets",revision:set.targets.revision,values:{prayerMeetings:1}}})).status()).toBe(403);

    const lead=THEME_QA_WORKSPACE_LEADER;
    expect((await leader.request.post("/api/auth",{headers:authHeaders,data:{action:"signin",email:lead.email,password:lead.password}})).ok()).toBeTruthy();
    const leaderData=await (await leader.request.get(api)).json();
    expect(leaderData.isOwner).toBe(false);
    expect(leaderData.canReport).toBe(true);
    // A separately assigned plan never replaces current group leadership.
    const leaderGroups=JSON.parse(originalGroups.toString("utf8")) as typeof groups;
    const leaderMen=leaderGroups.find(g=>g.id==="group-men-legacy")!;
    try {
      leaderMen.adminIds=leaderMen.adminIds.filter(id=>id!==lead.id);
      leaderMen.assistantAdminIds=(leaderMen.assistantAdminIds??[]).filter(id=>id!==lead.id);
      writeFileSync(groupsPath,JSON.stringify(leaderGroups,null,2));
      expect((await leader.request.get(api)).status()).toBe(403);
    } finally {writeFileSync(groupsPath,originalGroups);}
    // Override only the isolated Prisma adapter's synthetic plan fixture.
    const planStatusFile=path.join(E2E_DATA,"vision-performance-plan-status.txt");
    try {
      writeFileSync(planStatusFile,"draft");
      const draftPlan=await (await leader.request.get(api)).json();
      expect(draftPlan.planStatus).toBe("draft");
      expect(draftPlan.canReport).toBe(false);
      expect((await leader.request.post(api,{data:{action:"save-draft",month,revision:0,values:{engagedMen:1},summary:"Synthetic unapproved",blockers:"",nextSteps:""}})).status()).toBe(409);
    } finally {rmSync(planStatusFile,{force:true});}
    expect((await leader.request.post(api,{data:{action:"set-targets",revision:set.targets.revision,values:{prayerMeetings:1}}})).status()).toBe(403);
    expect((await leader.request.post(api,{data:{action:"submit",month:"2027-12",revision:0,values:{engagedMen:10},summary:"Synthetic future",blockers:"",nextSteps:""}})).status()).toBe(409);
    const leaderPage=await leader.newPage();
    await leaderPage.goto("/leadership/vision/workspaces?group=group-men-legacy",{waitUntil:"domcontentloaded"});
    await leaderPage.getByRole("link",{name:/Open performance tracker/}).click();
    await expect(leaderPage).toHaveURL(/\/leadership\/vision\/performance$/,{timeout:30000});
    const report=leaderPage.getByRole("region",{name:"Monthly performance report"});
    await expect(report).toBeVisible({timeout:30000});
    await expect(leaderPage.getByRole("region",{name:"Pastoral targets"})).toHaveCount(0);
    await report.getByLabel("Reporting month").selectOption(month);
    await report.locator('input[name="prayerMeetings"]').fill("1");
    await report.locator('input[name="prayerAttendance"]').fill("14");
    await report.locator('input[name="breakfastMeetings"]').fill("0");
    await report.locator('input[name="breakfastAttendance"]').fill("0");
    await report.locator('input[name="sundayServices"]').fill("4");
    await report.locator('input[name="sundayAttendance"]').fill("80");
    await report.getByLabel("Monthly summary").fill("Synthetic report for isolated QA.");
    await report.getByLabel("Next steps").fill("Synthetic planning.");
    await report.getByRole("button",{name:"Save draft"}).click();
    await expect(leaderPage.getByRole("status").filter({hasText:"Draft saved."})).toBeVisible({timeout:30000});
    const saved=(await (await leader.request.get(api)).json()).reports.find((r:{month:string})=>r.month===month);
    expect(saved.status).toBe("draft");
    expect(saved.values).toMatchObject({prayerMeetings:1,breakfastMeetings:0,sundayServices:4,sundayAttendance:80});
    expect(saved.values.engagedMen).toBeUndefined();
    expect(saved.updatedById).toBeUndefined();
    expect((await leader.request.post(api,{data:{action:"save-draft",month,revision:0,values:{engagedMen:1},summary:"Synthetic stale write",blockers:"",nextSteps:""}})).status()).toBe(409);
    for(const view of [
      {name:"phone-light",width:390,height:844,theme:"light"},
      {name:"phone-dark",width:390,height:844,theme:"dark"},
      {name:"desktop-light",width:1280,height:900,theme:"light"},
      {name:"desktop-dark",width:1280,height:900,theme:"dark"},
    ]){
      for(const [name,p] of [["leader",leaderPage],["pastor",ownerPage]] as const){
        await p.setViewportSize({width:view.width,height:view.height});
        await p.evaluate(theme=>localStorage.setItem("shanah-app-theme",theme),view.theme);
        await p.reload({waitUntil:"domcontentloaded"});
        const r=p.getByRole("region",{name:"Monthly performance report"});
        await expect(r).toBeVisible({timeout:30000});
        await r.getByLabel("Reporting month").selectOption(month);
        if(view.theme==="dark") await expect(p.locator("html")).toHaveClass(/dark/);
        else await expect(p.locator("html")).not.toHaveClass(/dark/);
        await p.evaluate(()=>document.fonts.ready);
        expect(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
        await p.screenshot({path:path.join(artifacts,name+"-"+view.name+".png"),fullPage:true});
        await r.screenshot({path:path.join(artifacts,name+"-report-"+view.name+".png")});
      }
    }
    await expect(report.locator('input[name="prayerMeetings"]')).toHaveValue("1");
    await expect(report.locator('input[name="breakfastMeetings"]')).toHaveValue("0");
    leaderPage.once("dialog",dialog=>dialog.accept());
    await report.getByRole("button",{name:"Submit monthly report"}).click();
    await expect(leaderPage.getByRole("status").filter({hasText:"Monthly report submitted"})).toBeVisible({timeout:30000});
    const sent=(await (await leader.request.get(api)).json()).reports.find((r:{month:string})=>r.month===month);
    expect(sent.status).toBe("submitted");
    expect((await leader.request.post(api,{data:{action:"review",month,revision:sent.revision}})).status()).toBe(403);
    expect((await leader.request.post(api,{data:{action:"save-draft",month,revision:sent.revision,values:{prayerMeetings:0},summary:"",blockers:"",nextSteps:""}})).status()).toBe(403);
    await ownerPage.reload({waitUntil:"domcontentloaded"});
    const ownerReport=ownerPage.getByRole("region",{name:"Monthly performance report"});
    await expect(ownerReport).toBeVisible({timeout:30000});
    await ownerReport.getByLabel("Reporting month").selectOption(month);
    await expect(ownerReport.getByText("Submitted · awaiting review")).toBeVisible();
    await expect(ownerReport.getByText("20",{exact:true})).toBeVisible();
    // Return through the real UI, verify that the report is editable again
    // and no longer contributes to the executive aggregate, then resubmit.
    const returnButton=ownerReport.getByRole("button",{name:"Return for revision"});
    await expect(returnButton).toBeEnabled({timeout:30000});
    const returnResponse=ownerPage.waitForResponse(r=>r.url().endsWith(api)&&r.request().method()==="POST"&&r.request().postDataJSON()?.action==="return",{timeout:30000});
    ownerPage.once("dialog",dialog=>dialog.accept());
    await returnButton.click();
    const returnedResponse=await returnResponse;
    expect(returnedResponse.status(), "Pastoral return API response").toBe(200);
    await expect(ownerPage.getByRole("status").filter({hasText:"Report returned to draft."})).toBeVisible({timeout:30000});
    const returned=(await (await leader.request.get(api)).json()).reports.find((r:{month:string})=>r.month===month);
    expect(returned.status).toBe("draft");
    expect(returned.revision).toBe(sent.revision+1);
    await expect(ownerPage.getByRole("region",{name:"Performance overview"})).toContainText(before.reports.filter((r:{status:string})=>r.status==="submitted"||r.status==="reviewed").length+" / 12");
    await leaderPage.reload({waitUntil:"domcontentloaded"});
    await expect(report).toBeVisible({timeout:30000});
    await report.getByLabel("Reporting month").selectOption(month);
    await expect(report.locator('input[name="prayerMeetings"]')).toHaveValue("1");
    await report.getByLabel("Monthly summary").fill("Synthetic report revised after pastoral return.");
    leaderPage.once("dialog",dialog=>dialog.accept());
    await report.getByRole("button",{name:"Submit monthly report"}).click();
    await expect(leaderPage.getByRole("status").filter({hasText:"Monthly report submitted"})).toBeVisible({timeout:30000});
    await ownerPage.reload({waitUntil:"domcontentloaded"});
    await expect(ownerReport).toBeVisible({timeout:30000});
    await ownerReport.getByLabel("Reporting month").selectOption(month);
    await expect(ownerReport.getByText("Synthetic report revised after pastoral return.")).toBeVisible();
    const reviewButton=ownerReport.getByRole("button",{name:"Mark reviewed"});
    await expect(reviewButton).toBeEnabled({timeout:30000});
    const reviewResponse=ownerPage.waitForResponse(r=>r.url().endsWith(api)&&r.request().method()==="POST"&&r.request().postDataJSON()?.action==="review",{timeout:30000});
    await reviewButton.click();
    expect((await reviewResponse).status(), "Pastoral review API response").toBe(200);
    await expect(ownerPage.getByRole("status").filter({hasText:"Monthly report reviewed."})).toBeVisible({timeout:30000});
    expect((await (await leader.request.get(api)).json()).reports.find((r:{month:string})=>r.month===month).status).toBe("reviewed");
    await ownerPage.goto("/leadership/vision/workspaces",{waitUntil:"domcontentloaded"});
    await expect(ownerPage.getByRole("region",{name:"Executive performance"})).toContainText((before.reports.filter((r:{status:string})=>r.status==="submitted"||r.status==="reviewed").length+1)+" / 12");
    await ownerPage.screenshot({path:path.join(artifacts,"executive-reviewed.png"),fullPage:true});
  } finally {await denied.close();await leader.close();await owner.close();}
});
