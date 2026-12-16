import { cookies } from "next/headers";
import { notFound,redirect } from "next/navigation";
import { WorshipPersonalNotesPage } from "@/components/groups/choir/notes/WorshipPersonalNotesPage";
import { getUserFromSession,SESSION_COOKIE } from "@/lib/auth-server";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import { requireNoteMember } from "@/lib/worship-personal-notes";
export const dynamic="force-dynamic";
export default async function NotesPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 const {id}=await params;if(id!==SHANAH_WORSHIP_GROUP_ID)notFound();
 const query=await searchParams;
 const jar=await cookies(),user=await getUserFromSession(jar.get(SESSION_COOKIE)?.value);
 if(!user)redirect("/sign-in?next="+encodeURIComponent("/groups/"+id+"/notes"));
 if(!(await requireNoteMember(user)))redirect("/groups/"+id);
 return <WorshipPersonalNotesPage groupId={id} ownerId={user.id} initialContext={query}/>;
}
