import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { E2E_DATA, E2E_USERS } from "./helpers/e2e-isolated-data";
import { THEME_QA_LEADER, THEME_QA_WORKSPACE_LEADER, THEME_QA_FINANCE_GUIDE_COUNTER, THEME_QA_FINANCE_ADMIN } from "../scripts/e2e-theme-qa-setup";
import { PERFORMANCE_CATALOGS, performancePath, validateCatalogReport, type PerformanceValues } from "../src/lib/vision-performance";

// File-backed synthetic assignments must survive a timed-out test safely. Hooks
// have their own Playwright teardown budget; retries start from the original
// setup bytes, not partially modified fixtures. Never touch a remote server.
const groupsPath=path.join(E2E_DATA,"groups.json"), readinessPath=path.join(E2E_DATA,"ministry-readiness-completions.json");
const fixture=path.join(E2E_DATA,"vision-performance-expanded.txt");
function replaceFixture(file:string, bytes:string|Buffer) {
  // Never expose partially written synthetic authorization JSON to the server.
  const temp=file+".expansion-tmp";
  writeFileSync(temp,bytes);
  renameSync(temp,file);
}
function restoreExpansionFixtures() {
  for (const file of [groupsPath,readinessPath]) replaceFixture(file,readFileSync(file+".expansion-baseline"));
  rmSync(fixture,{force:true});
}
test.beforeEach(({},info)=>{
  if(process.env.PLAYWRIGHT_BASE_URL)return;
  if(info.retry===0) for(const file of [groupsPath,readinessPath]) writeFileSync(file+".expansion-baseline",readFileSync(file));
  restoreExpansionFixtures();
});
test.afterEach(()=>{
  if(!process.env.PLAYWRIGHT_BASE_URL)restoreExpansionFixtures();
});

test("nine additional ministry catalogs keep independent records, permissions and responsive forms", async ({ browser }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), "Synthetic isolated fixtures only");
  test.setTimeout(480_000);
  const catalogs = PERFORMANCE_CATALOGS.filter(c => c.key !== "men");
  const artifacts = path.join(process.cwd(),"test-results","theme-qa","ministry-performance-expansion");
  mkdirSync(artifacts,{recursive:true});
  const originalGroups=readFileSync(groupsPath+".expansion-baseline"), originalReadiness=readFileSync(readinessPath+".expansion-baseline");
  type Group={id:string;memberIds:string[];adminIds:string[];assistantAdminIds?:string[]};
  const lead=THEME_QA_WORKSPACE_LEADER;
  const authHeaders={"x-forwarded-for":"192.0.2."+String(82+test.info().retry)};
  const owner=await browser.newContext({viewport:{width:390,height:844}}), leader=await browser.newContext({viewport:{width:390,height:844}}), denied=await browser.newContext();
  for(const context of [owner,leader,denied]) {
    context.setDefaultTimeout(30_000);
    context.setDefaultNavigationTimeout(45_000);
  }
  const month="2027-03";
  function onlyRole(key:string, user=lead.id) {
    const groups=JSON.parse(originalGroups.toString("utf8")) as Group[];
    for(const catalog of catalogs) {
      const g=groups.find(item=>item.id===catalog.groupId);
      if(!g) throw new Error("Missing isolated group "+catalog.groupId);
      g.adminIds=g.adminIds.filter(id=>id!==user);
      g.assistantAdminIds=(g.assistantAdminIds??[]).filter(id=>id!==user);
      if(catalog.key===key) {
        g.memberIds=[...new Set([...g.memberIds,user])];
        g.adminIds=[...new Set([...g.adminIds,user])];
      }
    }
    replaceFixture(groupsPath,JSON.stringify(groups,null,2));
  }
  const views = [
    {name:"phone-light",width:390,height:844,theme:"light"},
    {name:"phone-dark",width:390,height:844,theme:"dark"},
    {name:"desktop-light",width:1280,height:900,theme:"light"},
    {name:"desktop-dark",width:1280,height:900,theme:"dark"},
  ];
  // Isolate document loads from pending client navigation or Fast Refresh in
  // previous ministry pages. Retry only one interrupted transport-level GET;
  // exact destination, status, heading, permissions and UI actions still pass.
  async function openPage(context:typeof owner, route:string, view:typeof views[number], label:string) {
    for(let attempt=0;attempt<2;attempt++){
      const page=await context.newPage();
      await page.setViewportSize({width:view.width,height:view.height});
      await page.addInitScript(theme=>localStorage.setItem("shanah-app-theme",theme),view.theme);
      try {
        const response=await page.goto(route,{waitUntil:"domcontentloaded",timeout:45000});
        expect(response?.status(),label+" document status").toBe(200);
        await expect(page,label+" document destination").toHaveURL(url=>url.pathname+url.search===route,{timeout:15000});
        return page;
      } catch(error) {
        console.log("Performance expansion QA document load: "+label+" destination="+page.url()+" attempt="+(attempt+1));
        if(attempt!==0||!(error instanceof Error)||!error.message.includes("net::ERR_ABORTED"))throw error;
        await page.close();
      }
    }
    throw new Error("Document navigation did not complete: "+label);
  }
  async function signIn(context:typeof owner,user:{email:string;password:string}) {
    expect((await context.request.post("/api/auth",{headers:authHeaders,data:{action:"signin",email:user.email,password:user.password}})).ok()).toBeTruthy();
  }
  try {
    replaceFixture(fixture,String(Date.now()));
    const menBefore=await (async()=>{await signIn(owner,THEME_QA_LEADER);return (await owner.request.get(performancePath("men",true))).json();})();
    await signIn(leader,lead);
    const warmup=await openPage(owner,"/leadership/vision/workspaces",views[0],"owner workspace warm-up");
    await expect(warmup.getByRole("heading",{name:"Ministry workspaces"})).toBeVisible({timeout:30000});
    await warmup.close();
    expect((await denied.request.get(performancePath("women",true))).status()).toBe(401);
    expect((await denied.request.get(performancePath("cares",true))).status()).toBe(401);
    // A private, initially empty Cares group must be manageable by an existing
    // Admin Group member without enrolling that administrator or unlocking chat.
    const caresGroupId="group-shanah-cares";
    const caresDetail="/api/groups?id="+caresGroupId;
    const caresChat="/api/groups/chat?groupId="+caresGroupId+"&markRead=0";
    expect((await denied.request.get(caresDetail)).status()).toBe(404);
    await signIn(denied,E2E_USERS.stranger);
    expect((await denied.request.get(caresDetail)).status()).toBe(404);
    expect((await (await denied.request.get("/api/groups")).json()).groups.some((g:{id:string})=>g.id===caresGroupId)).toBe(false);
    for(const c of catalogs) expect((await denied.request.get(performancePath(c.key,true))).status()).toBe(403);
    await signIn(denied,THEME_QA_FINANCE_ADMIN);
    const adminDetail=await denied.request.get(caresDetail);
    expect(adminDetail.status()).toBe(200);
    expect((await adminDetail.json()).group).toMatchObject({id:caresGroupId,visibility:"private",requiresApproval:true,signupVisible:false,isSystem:true,isMember:false,isAdmin:false});
    expect((await (await denied.request.get("/api/groups")).json()).groups.some((g:{id:string})=>g.id===caresGroupId)).toBe(true);
    expect((await (await denied.request.get("/api/groups?mine=1")).json()).groups.some((g:{id:string})=>g.id===caresGroupId)).toBe(false);
    expect((await denied.request.get(caresChat)).status()).toBe(403);
    expect((await denied.request.get(performancePath("cares",true))).status()).toBe(403);
    for(const view of views){
      const adminPage=await openPage(denied,"/groups/"+caresGroupId+"?manage=1",view,"Cares admin roster "+view.name);
      await expect(adminPage.locator("#group-member-add")).toBeVisible({timeout:30000});
      if(view.theme==="dark") await expect(adminPage.locator("html")).toHaveClass(/dark/);
      else await expect(adminPage.locator("html")).not.toHaveClass(/dark/);
      expect(await adminPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2)).toBeTruthy();
      await adminPage.evaluate(()=>document.fonts.ready);
      await adminPage.screenshot({path:path.join(artifacts,"cares-admin-"+view.name+".png"),fullPage:true});
      await adminPage.close();
    }
    await signIn(denied,THEME_QA_FINANCE_GUIDE_COUNTER);
    for(const c of catalogs) expect((await denied.request.get(performancePath(c.key,true))).status()).toBe(403);
    for(const wrong of ["prayer","ushering","covenant-partners","__proto__",""]) {
      expect((await owner.request.get(performancePath(wrong,true))).status()).toBe(403);
    }
    expect((await owner.request.get("/api/vision/performance?ministry=kids&ministry=teens")).status()).toBe(403);
    // Explicit existing training gate remains even with synthetic plan assignment.
    onlyRole("kids");
    expect((await leader.request.get(performancePath("kids",true))).status()).toBe(403);
    replaceFixture(readinessPath,JSON.stringify(JSON.parse(originalReadiness.toString("utf8")).filter((r:{id:string})=>r.id!=="theme-qa-workspace-training-required"),null,2));
    // Group leadership without Vision assignment must not grant performance access.
    const other=E2E_USERS.partnerA;
    await signIn(denied,other);
    onlyRole("women",other.id);
    expect((await denied.request.get(performancePath("women",true))).status()).toBe(403);
    onlyRole("cares",other.id);
    expect((await denied.request.get(performancePath("cares",true))).status()).toBe(403);
    // Assigned Vision alone must not grant access without current group leadership.
    onlyRole("women");
    expect((await leader.request.get(performancePath("cares",true))).status()).toBe(403);
    onlyRole("cares");
    const leaderDetail=await leader.request.get(caresDetail);
    expect(leaderDetail.status()).toBe(200);
    expect((await leaderDetail.json()).group).toMatchObject({id:caresGroupId,isMember:true,isAdmin:true,visibility:"private"});
    const memberOnly=JSON.parse(readFileSync(groupsPath,"utf8")) as Group[];
    const careGroup=memberOnly.find(g=>g.id==="group-shanah-cares")!;
    careGroup.adminIds=careGroup.adminIds.filter(id=>id!==lead.id);
    replaceFixture(groupsPath,JSON.stringify(memberOnly,null,2));
    expect((await leader.request.get(performancePath("cares",true))).status()).toBe(403);
    for(const c of catalogs){
      console.log("Performance expansion QA starting: "+c.key);
      onlyRole(c.key);
      const api=performancePath(c.key,true), pagePath=performancePath(c.key);
      for(const other of catalogs.filter(item=>item.key!==c.key)) {
        expect((await leader.request.get(performancePath(other.key,true))).status(),c.key+" cannot access "+other.key).toBe(403);
      }
      const blank=await (await owner.request.get(api)).json();
      expect(blank.ministryKey).toBe(c.key);
      expect(blank.targets).toEqual({values:{},revision:0});
      expect(blank.reports).toEqual([]);
      const goal=c.targets[0];
      const targetValues={[goal.key]:Math.min(goal.max,5)};
      expect((await leader.request.post(api,{data:{action:"set-targets",revision:0,values:targetValues}})).status()).toBe(403);
      const set=await owner.request.post(api,{data:{action:"set-targets",revision:0,values:targetValues}});
      expect(set.status(),c.key+" target save").toBe(200);
      expect((await set.json()).targets.values).toEqual(targetValues);
      expect((await owner.request.post(api,{data:{action:"set-targets",revision:0,values:targetValues}})).status()).toBe(409);
      const first=c.fields[0];
      const values:PerformanceValues={[first.key]:1};
      // All linked totals provided together, including chains of slot counts.
      for(const [a,b] of c.pairs) if(values[a]!==undefined||values[b]!==undefined){values[a]??=1;values[b]??=1;}
      expect(validateCatalogReport(c,values)).toBeNull();
      const payload={month,values,summary:c.aggregateOnly?"":"Synthetic aggregate report",blockers:"",nextSteps:c.aggregateOnly?"":"Synthetic improvement"};
      if(c.aggregateOnly) {
        expect((await leader.request.post(api,{data:{...payload,action:"save-draft",revision:0,summary:"Synthetic forbidden free text"}})).status()).toBe(400);
        const home=await (await leader.request.get("/api/home/workspaces")).json();
        expect(home.workspaces).toEqual(expect.arrayContaining([expect.objectContaining({label:"Shanah Cares",path:"/leadership/vision/workspaces?group="+c.groupId})]));
        const legacy=await leader.request.get("/api/vision/workspaces?ministry=cares");
        expect(legacy.ok()).toBeTruthy();
        expect((await legacy.json()).plans).toEqual([]);
      }
      expect((await leader.request.post(api,{data:{...payload,action:"save-draft",revision:0,values:{unexpectedPersonalField:1}}})).status()).toBe(400);
      expect((await leader.request.post(api,{data:{...payload,action:"save-draft",month:"2027-12",revision:0}})).status()).toBe(409);
      const draft=await leader.request.post(api,{data:{...payload,action:"save-draft",revision:0}});
      expect(draft.status(),c.key+" draft save").toBe(200);
      const saved=(await draft.json()).reports[0];
      expect(saved.values).toEqual(values);
      expect(saved.status).toBe("draft");
      if(c.aggregateOnly) expect([saved.summary,saved.blockers,saved.nextSteps]).toEqual(["","",""]);
      expect(saved.updatedById).toBeUndefined();
      expect((await leader.request.post(api,{data:{...payload,action:"save-draft",revision:0}})).status()).toBe(409);
      console.log("Performance expansion QA API checks passed: "+c.key);
      // Real workspace entry for every department, without replacing specialized tools.
      const workspace=c.workspacePath??("/leadership/vision/workspaces?group="+c.groupId);
      await test.step(c.key+" workspace navigation",async()=>{
        const entryViews=c.key==="kids"||c.aggregateOnly?views:[views[0]];
        for(const [index,view] of entryViews.entries()){
          const page=await openPage(leader,workspace,view,c.key+" entry "+view.name);
          if(c.aggregateOnly){
            await expect(page.getByRole("heading",{name:"Shanah Cares",exact:true})).toBeVisible();
            await expect(page.getByRole("region",{name:"Proposed outreach initiatives"})).toBeVisible();
            await expect(page.getByRole("region",{name:"Task summary"})).toHaveCount(0);
            await expect(page.getByText("Open vision document",{exact:false})).toHaveCount(0);
            if(view.theme==="dark")await expect(page.locator("html")).toHaveClass(/dark/);
            else await expect(page.locator("html")).not.toHaveClass(/dark/);
            expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
            await page.evaluate(()=>document.fonts.ready);
            await page.screenshot({path:path.join(artifacts,"cares-entry-"+view.name+".png"),fullPage:true});
          }
          const link=page.getByRole("link",{name:c.workspacePath?/Ministry performance & monthly reporting/:/Open performance tracker/});
          await expect(link).toHaveAttribute("href",pagePath,{timeout:30000});
          if(c.key==="kids"){
            // The fixed Kids shell must contain the real actionable link.
            await expect(page.getByRole("heading",{name:"Shanah Kids",exact:true})).toBeVisible({timeout:30000});
            await expect(page.locator(".kids-shell .kids-scroll").getByRole("link",{name:/Ministry performance & monthly reporting/})).toHaveAttribute("href",pagePath);
            if(view.theme==="dark")await expect(page.locator("html")).toHaveClass(/dark/);
            else await expect(page.locator("html")).not.toHaveClass(/dark/);
            await link.scrollIntoViewIfNeeded({timeout:15000});
            await link.click({trial:true,timeout:15000});
            await expect(link).toBeInViewport();
            await page.screenshot({path:path.join(artifacts,"kids-entry-"+view.name+".png"),timeout:30000});
          }
          if(index===entryViews.length-1){
            await link.click({timeout:20000});
            await expect(page).toHaveURL(url=>url.pathname+url.search===pagePath,{timeout:30000});
            await expect(page.getByRole("heading",{name:c.title+" performance",exact:true})).toBeVisible({timeout:30000});
            await expect(page.getByRole("region",{name:"Monthly performance report"})).toBeVisible();
          }
          await page.close();
        }
      });
      console.log("Performance expansion QA navigation passed: "+c.key);
      // Each role/theme has a fresh document; responsive widths are exercised
      // on that page. Only the final leader page stays open for actual submit.
      let submitPage:Awaited<ReturnType<typeof openPage>>|undefined;
      for(const [role,context] of [["leader",leader],["pastor",owner]] as const){
        for(const theme of ["light","dark"]){
          const themedViews=views.filter(view=>view.theme===theme);
          const page=await openPage(context,pagePath,themedViews[0],c.key+" "+role+" "+theme);
          console.log("Performance expansion QA checking: "+c.key+" "+role+" "+theme);
          await expect(page.getByRole("heading",{name:c.title+" performance",exact:true})).toBeVisible({timeout:30000});
          for(const view of themedViews){
            await page.setViewportSize({width:view.width,height:view.height});
            const report=page.getByRole("region",{name:"Monthly performance report"});
            await expect(report).toBeVisible();
            if(view.theme==="dark")await expect(page.locator("html")).toHaveClass(/dark/);
            else await expect(page.locator("html")).not.toHaveClass(/dark/);
            if(c.aggregateOnly) await expect(report.locator("textarea")).toHaveCount(0);
            if(role==="leader"){
              await expect(page.getByRole("region",{name:"Pastoral targets"})).toHaveCount(0);
              await expect(report.locator('input[name="'+first.key+'"]')).toHaveValue("1");
            } else await expect(page.getByRole("region",{name:"Pastoral targets"})).toBeVisible();
            await page.evaluate(()=>document.fonts.ready);
            expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),c.key+" "+role+" "+view.name).toBeTruthy();
            await page.screenshot({path:path.join(artifacts,c.key+"-"+role+"-"+view.name+".png"),fullPage:true,timeout:30000});
          }
          if(role==="leader"&&theme==="dark")submitPage=page;
          else await page.close();
        }
      }
      if(!submitPage)throw new Error("Missing actual leader submit page for "+c.key);
      const leaderPage=submitPage;
      console.log("Performance expansion QA screenshots saved: "+c.key);
      const report=leaderPage.getByRole("region",{name:"Monthly performance report"});
      const submit=report.getByRole("button",{name:"Submit monthly report"});
      await expect(submit).toBeEnabled({timeout:30000});
      const posted=leaderPage.waitForResponse(r=>r.url().endsWith(api)&&r.request().method()==="POST"&&r.request().postDataJSON()?.action==="submit",{timeout:30000});
      leaderPage.once("dialog",d=>d.accept());
      await submit.click();
      expect((await posted).status(),c.key+" UI submit").toBe(200);
      await expect(leaderPage.getByRole("status").filter({hasText:"Monthly report submitted"})).toBeVisible();
      const submitted=(await (await leader.request.get(api)).json()).reports[0];
      expect(submitted.status).toBe("submitted");
      expect((await leader.request.post(api,{data:{action:"review",month,revision:submitted.revision}})).status()).toBe(403);
      const returned=await owner.request.post(api,{data:{action:"return",month,revision:submitted.revision}});
      expect(returned.status()).toBe(200);
      const returnedReport=(await returned.json()).reports[0];
      expect(returnedReport.status).toBe("draft");
      const resubmitted=await leader.request.post(api,{data:{...payload,action:"submit",revision:returnedReport.revision}});
      expect(resubmitted.status()).toBe(200);
      const review=await owner.request.post(api,{data:{action:"review",month,revision:(await resubmitted.json()).reports[0].revision}});
      expect(review.status()).toBe(200);
      expect((await review.json()).reports[0].status).toBe("reviewed");
      await leaderPage.close();
      console.log("Performance expansion QA completed: "+c.key);
    }
    expect(await (await owner.request.get(performancePath("men",true))).json()).toEqual(menBefore);
    for(const view of views){
      const ownerPage=await openPage(owner,"/leadership/vision/workspaces",view,"executive "+view.name);
      const executive=ownerPage.getByRole("region",{name:"Executive performance"});
      await expect(executive).toBeVisible({timeout:30000});
      if(view.theme==="dark")await expect(ownerPage.locator("html")).toHaveClass(/dark/);
      else await expect(ownerPage.locator("html")).not.toHaveClass(/dark/);
      for(const c of catalogs){
        const row=executive.getByRole("listitem").filter({hasText:c.title+" performance & targets"});
        await expect(row).toContainText("1 / 12 months reported");
        await expect(row).toContainText("1 reviewed");
      }
      expect(await ownerPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
      await ownerPage.evaluate(()=>document.fonts.ready);
      await executive.screenshot({path:path.join(artifacts,"executive-"+view.name+".png"),timeout:30000});
      await ownerPage.close();
    }
  }finally{
    // Stop all browser requests before restoring role fixtures.
    await Promise.allSettled([denied.close(),leader.close(),owner.close()]);
    restoreExpansionFixtures();
  }
});
