import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { requireNoteMember, listPersonalNotes, listSharedNotes, getPersonalNote, savePersonalNote, deletePersonalNote, sharePersonalNote, PersonalNoteConflictError } from "@/lib/worship-personal-notes";
import { saveChatAttachment } from "@/lib/chat-server";

async function member() {
 const jar=await cookies(), user=await getUserFromSession(jar.get(SESSION_COOKIE)?.value);
 if(!user)return {response:NextResponse.json({error:"Sign in required."},{status:401})};
 if(!(await requireNoteMember(user)))return {response:NextResponse.json({error:"Worship membership and required training are needed."},{status:403})};
 return {user};
}
function missingVersion(body:Record<string,unknown>) {
 return typeof body.id==="string"&&body.id.length>0&&body.action!=="share"&&typeof body.expectedUpdatedAt!=="string";
}
function invalidVersion(body:Record<string,unknown>) {
 return typeof body.expectedUpdatedAt==="string"&&Number.isNaN(new Date(body.expectedUpdatedAt).getTime());
}
export async function GET(request:Request) {
 const access=await member();if("response" in access)return access.response;
 const params=new URL(request.url).searchParams,q=params.get("q")??"";
 const notes=params.get("sharedWithMe")==="1"?await listSharedNotes(access.user,q):await listPersonalNotes(access.user.id,q);
 return NextResponse.json({notes});
}
export async function POST(request:Request) {
 const access=await member();if("response" in access)return access.response;
 const contentType=request.headers.get("content-type")??"";
 if(contentType.toLowerCase().includes("multipart/form-data")) {
  const form=await request.formData(),file=form.get("file");
  if(!(file instanceof File))return NextResponse.json({error:"Recording file is required."},{status:400});
  if(!file.type.toLowerCase().startsWith("audio/"))return NextResponse.json({error:"Only personal audio recordings can be attached here."},{status:415});
  const noteId=String(form.get("noteId")??""),expectedUpdatedAt=String(form.get("expectedUpdatedAt")??"");
  if(!noteId||!expectedUpdatedAt||Number.isNaN(new Date(expectedUpdatedAt).getTime()))return NextResponse.json({error:"Save the note before uploading a recording."},{status:428});
  const current=await getPersonalNote(access.user.id,noteId);
  if(!current)return NextResponse.json({error:"Note not found."},{status:404});
  try {
   const saved=await saveChatAttachment({ownerId:access.user.id,file});
   const attachmentId=saved.attachmentUrl.replace(/^chat:/,"");
   try {
    const note=await savePersonalNote(access.user.id,{id:noteId,expectedUpdatedAt,attachmentIds:[...current.attachmentIds,attachmentId]});
    return note?NextResponse.json({attachmentId,note},{status:201}):NextResponse.json({error:"Note not found."},{status:404});
   } catch(error) {
    await (await import("@/lib/db")).prisma.chatAttachmentMeta.updateMany({where:{id:attachmentId,ownerId:access.user.id,deletedAt:null},data:{deletedAt:new Date()}}).catch(()=>undefined);
    if(error instanceof PersonalNoteConflictError)return NextResponse.json({error:error.message,note:error.current},{status:409});
    throw error;
   }
  } catch(error) {
   if(error instanceof PersonalNoteConflictError)return NextResponse.json({error:error.message,note:error.current},{status:409});
   return NextResponse.json({error:"Could not save this private recording."},{status:400});
  }
 }
 const body=await request.json();
 if(missingVersion(body))return NextResponse.json({error:"Refresh the note before saving this change."},{status:428});
 if(invalidVersion(body))return NextResponse.json({error:"A valid expected note version is required."},{status:400});
 try {
  const note=await savePersonalNote(access.user.id,body);
  return note?NextResponse.json({note}):NextResponse.json({error:"Note not found."},{status:404});
 } catch(error) {
  if(error instanceof PersonalNoteConflictError)return NextResponse.json({error:error.message,note:error.current},{status:409});
  if(error instanceof Error&&error.message.includes("expected note version"))return NextResponse.json({error:error.message},{status:400});
  throw error;
 }
}
export async function PATCH(request:Request) {
 const access=await member();if("response" in access)return access.response;
 const body=await request.json();
 if(missingVersion(body))return NextResponse.json({error:"Refresh the note before saving this change."},{status:428});
 if(invalidVersion(body))return NextResponse.json({error:"A valid expected note version is required."},{status:400});
 if(body.action==="share") {
  const audience=body.audience==="worship-team"||body.audience==="worship-leaders"?body.audience:"private";
  const note=await sharePersonalNote(access.user.id,String(body.id??""),audience,body.enabled!==false);
  return note?NextResponse.json({note}):NextResponse.json({error:"Note not found."},{status:404});
 }
 try {
  const note=await savePersonalNote(access.user.id,body);
  return note?NextResponse.json({note}):NextResponse.json({error:"Note not found."},{status:404});
 } catch(error) {
  if(error instanceof PersonalNoteConflictError)return NextResponse.json({error:error.message,note:error.current},{status:409});
  if(error instanceof Error&&error.message.includes("expected note version"))return NextResponse.json({error:error.message},{status:400});
  throw error;
 }
}
export async function DELETE(request:Request) {
 const access=await member();if("response" in access)return access.response;
 const id=new URL(request.url).searchParams.get("id")??"";
 return await deletePersonalNote(access.user.id,id)?new NextResponse(null,{status:204}):NextResponse.json({error:"Note not found."},{status:404});
}
