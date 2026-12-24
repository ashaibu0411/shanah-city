import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getVisionActor } from "@/lib/vision-center-access-server";
import { withReadOnlyNavigation } from "@/lib/read-only-navigation";
import { getGroups } from "@/lib/group-server";
import { ADMIN_GROUP_ID, CHURCH_MINISTRY_GROUPS, LEADERS_GROUP_ID, PASTORS_GROUP_ID } from "@/lib/church-groups";
import { getConfiguredWorshipGroupId } from "@/lib/worship-access-server";
import { getConfiguredKidsGroupId } from "@/lib/kids-access-server";
import { getConfiguredFrontLinersGroupId } from "@/lib/frontliners-access-server";
import { getConfiguredFollowUpGroupId } from "@/lib/follow-up-access-server";
import { isMemberTrainingRequired } from "@/lib/ministry-readiness-server";
import { leadershipReviewRows } from "@/lib/senior-pastor-workspaces";
import "../workspaces/department-workspace.css";

export const dynamic="force-dynamic";

export default async function SeniorPastorAccessReview() {
  const {user,isOwner}=await withReadOnlyNavigation(getVisionActor);
  if(!user) redirect("/sign-in?next=%2Fleadership%2Fvision%2Faccess-review");
  if(!isOwner) notFound();
  const userId=user.id;
  const data=await withReadOnlyNavigation(async()=>{
    const groups=await getGroups();
    const adminGroup=groups.find(g=>g.id===ADMIN_GROUP_ID);
    const admin=Boolean(adminGroup?.memberIds.includes(userId));
    const officialIds=new Set(CHURCH_MINISTRY_GROUPS.filter(g=>["ministry","choir","youth"].includes(g.category)&&![LEADERS_GROUP_ID,PASTORS_GROUP_ID].includes(g.id)).map(g=>g.id));
    for(const id of [getConfiguredWorshipGroupId(),getConfiguredKidsGroupId(),getConfiguredFrontLinersGroupId(),getConfiguredFollowUpGroupId()]) if(id&&![ADMIN_GROUP_ID,LEADERS_GROUP_ID,PASTORS_GROUP_ID].includes(id))officialIds.add(id);
    const rows=leadershipReviewRows(groups,userId,officialIds);
    const coverage=await Promise.all(rows.map(async row=>{
      const group=groups.find(g=>g.id===row.id)!;
      const others=[...new Set(group.adminIds.filter(id=>id!==userId&&group.memberIds.includes(id)))];
      const ready=await Promise.all(others.map(id=>isMemberTrainingRequired(id,group).then(required=>!required).catch(()=>null)));
      return {...row,cleared:ready.filter(v=>v===true).length,unknown:ready.some(v=>v===null)};
    }));
    return {admin,coverage};
  }).catch(()=>null);
  return <main className="directory-page dw-page pb-24">
    <Link className="dw-back" href="/">← My Workspaces</Link>
    <header className="dw-header"><p className="dw-muted">Senior Pastor</p><h1>Leadership access review</h1><p>Review your ministry responsibilities before handing them over.</p></header>
    {!data ? <section className="dw-panel"><h2>Role information unavailable</h2><p role="status">Refresh to try again. No roles have been changed.</p></section> : <>
      <section className="dw-panel">
        <h2>Churchwide access</h2>
        <ul className="dw-list">
          <li><div><strong>Senior Pastor oversight</strong><p className="dw-muted">Vision approvals, ministry management and report review are independent of group leadership.</p></div><span className="dw-status">Assigned</span></li>
          <li><div><strong>Admin Group access</strong><p className="dw-muted">{data.admin?"Your current Admin Group membership provides the app's existing administrator privileges.":"The Senior Pastor role is separate from Admin Group membership. Verify administrator access before handing over leadership roles."}</p></div><span className="dw-status">{data.admin?"Assigned":"Not assigned"}</span></li>
        </ul>
        <Link className="dw-action" href="/admin">Open authorized administration tools →</Link>
        <p className="dw-note">Finance, safeguarding and confidential counseling access remain subject to their own authorization rules. This review does not grant access.</p>
      </section>
      <section className="dw-panel" aria-label="My official ministry leadership roles">
        <div className="dw-heading-row"><h2>My ministry leadership assignments</h2><strong>{data.coverage.length}</strong></div>
        <p className="dw-muted">Official ministries only. Counts include other current primary leaders who are still group members and whose existing training checks pass. No member identities are shown.</p>
        {data.coverage.length===0 ? <p className="dw-empty">You have no current official ministry leadership assignments.</p> : <ul className="dw-list">
          {data.coverage.map(row=><li key={row.id}>
            <div className="min-w-0">
              <strong>{row.name}</strong>
              <p className="dw-muted">{row.role} · {row.otherPrimaryLeaders} other primary {row.otherPrimaryLeaders===1?"leader":"leaders"}</p>
              <p className="dw-muted">{row.unknown?"Some training checks unavailable.":row.cleared+" other primary "+(row.cleared===1?"leader":"leaders")+" cleared by current training checks."}</p>
              <p className="dw-muted">{row.cleared===0?"Keep this assignment until another eligible primary leader is confirmed.":row.id===getConfiguredWorshipGroupId()?"Worship plan management still depends on a worship leadership role; review access before any handover.":"Review department-specific operational access and leadership coverage before handover."}</p>
              <Link className="dw-back" href={"/groups/"+encodeURIComponent(row.id)}>Open ministry group →</Link>
            </div>
            <span className="dw-status">{row.cleared===0?"Keep role":"Review"}</span>
          </li>)}
        </ul>}
      </section>
      <section className="dw-panel"><h2>Before removing any leadership role</h2><p className="dw-note">Confirm the department has an eligible replacement, that your required operational access remains available, and that membership, existing Vision assignments and confidential permissions remain unchanged. This screen is read-only. It will never remove or promote anyone.</p><Link className="dw-action" href="/leadership/vision/workspaces">Open the Senior Pastor workspace →</Link></section>
    </>}
  </main>;
}
