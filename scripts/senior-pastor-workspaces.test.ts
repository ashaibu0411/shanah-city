import assert from "node:assert/strict";
import { seniorPastorHomeWorkspaces, leadershipReviewRows, type HomeWorkspace } from "../src/lib/senior-pastor-workspaces.ts";
const item=(path:string,label=path):HomeWorkspace=>({path,label,description:"Synthetic",iconPath:"/groups"});
const grouped=seniorPastorHomeWorkspaces([item("/worship"),item("/kids-ministry"),item("/worship")],[item("/finance"),item("/leadership/ask-shepherd"),item("/unknown")]);
assert.deepEqual(grouped.filter(x=>!x.section).map(x=>x.path),["/leadership/vision/workspaces","/admin","/finance","/leadership/ask-shepherd"]);
assert.deepEqual(grouped.filter(x=>x.section==="departments").map(x=>x.path),["/worship","/kids-ministry","/leadership/vision/access-review"]);
assert.deepEqual(seniorPastorHomeWorkspaces([],[]).map(x=>x.path),["/leadership/vision/workspaces","/admin","/leadership/vision/access-review"]);
const rows=leadershipReviewRows([
  {id:"men",name:"Men",memberIds:["owner","other"],adminIds:["owner","other","other","stale"]},
  {id:"kids",name:"Kids",memberIds:["owner","other"],adminIds:["other"],assistantAdminIds:["owner"]},
  {id:"prayer",name:"Prayer",memberIds:["owner"],adminIds:["owner"]},
  {id:"not-member",name:"Not a member",memberIds:["other"],adminIds:["owner"]},
  {id:"admin",name:"Admin",memberIds:["owner"],adminIds:["owner"]},
],"owner",new Set(["men","kids","prayer","not-member"]));
assert.deepEqual(rows,[
  {id:"kids",name:"Kids",role:"Assistant leader",otherPrimaryLeaders:1},
  {id:"men",name:"Men",role:"Primary leader",otherPrimaryLeaders:1},
  {id:"prayer",name:"Prayer",role:"Primary leader",otherPrimaryLeaders:0},
]);
assert.ok(!JSON.stringify(rows).includes('"other"')&&!JSON.stringify(rows).includes('"stale"'));
console.log("Senior Pastor compact layout, permission-preserving link ordering and private assignment review passed");
