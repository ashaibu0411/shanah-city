import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { requireNoteMember, readPersonalNoteAudioForUser } from "@/lib/worship-personal-notes";
export async function GET(request:Request) {
 const jar=await cookies(),user=await getUserFromSession(jar.get(SESSION_COOKIE)?.value);
 if(!user)return NextResponse.json({error:"Sign in required."},{status:401});
 if(!(await requireNoteMember(user)))return NextResponse.json({error:"Worship access required."},{status:403});
 const params=new URL(request.url).searchParams,id=params.get("id")??"",noteId=params.get("noteId")??"";
 if(!/^[\w-]+$/.test(id)||!noteId)return NextResponse.json({error:"Recording not found."},{status:404});
 const result=await readPersonalNoteAudioForUser(user,noteId,id);
 if(!result||!result.file)return NextResponse.json({error:"Recording not found."},{status:404});
 return new NextResponse(result.file as BodyInit,{headers:{"Content-Type":result.record.contentType,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
