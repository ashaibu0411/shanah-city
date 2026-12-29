import { cookies } from "next/headers";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canAccessKidsMinistry } from "@/lib/kids-access-server";
import { curriculumRoomIndexBySlug, curriculumWeekBySlug } from "@/lib/kids-curriculum-resource-pack";
import week01 from "@/lib/kids-coloring-assets/week-01.json";
import week02 from "@/lib/kids-coloring-assets/week-02.json";
import week03 from "@/lib/kids-coloring-assets/week-03.json";
import week04 from "@/lib/kids-coloring-assets/week-04.json";
import week05 from "@/lib/kids-coloring-assets/week-05.json";
import week06 from "@/lib/kids-coloring-assets/week-06.json";
import week07 from "@/lib/kids-coloring-assets/week-07.json";
import week08 from "@/lib/kids-coloring-assets/week-08.json";
import week09 from "@/lib/kids-coloring-assets/week-09.json";
import week10 from "@/lib/kids-coloring-assets/week-10.json";
import week11 from "@/lib/kids-coloring-assets/week-11.json";
import week12 from "@/lib/kids-coloring-assets/week-12.json";
import week13 from "@/lib/kids-coloring-assets/week-13.json";

export const dynamic = "force-dynamic";
const assets = [week01, week02, week03, week04, week05, week06, week07, week08, week09, week10, week11, week12, week13];
const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request, { params }: { params: Promise<{ week: string; room: string }> }) {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) return new Response("Sign in required", { status: 401, headers: privateHeaders });
  if (!(await canAccessKidsMinistry(user))) return new Response("Not authorized", { status: 403, headers: privateHeaders });
  const { week, room } = await params;
  const weekInfo = curriculumWeekBySlug(week);
  const roomIndex = curriculumRoomIndexBySlug(room);
  if (!weekInfo || roomIndex === null || roomIndex === 3) return new Response("Not found", { status: 404, headers: privateHeaders });
  const asset = assets[weekInfo.weekIndex];
  const format = new URL(request.url).searchParams.get("format");
  if (format !== null && format !== "png" && format !== "pdf") return new Response("Not found", { status: 404, headers: privateHeaders });
  const preview = format === "png";
  const filename = "shanah-kids-week-" + String(weekInfo.weekIndex + 1).padStart(2, "0") + "-coloring";
  return new Response(Uint8Array.from(Buffer.from(preview ? asset.png : asset.pdf, "base64")), {
    headers: {
      ...privateHeaders, "Content-Type": preview ? "image/png" : "application/pdf",
      "Content-Disposition": (preview ? "inline" : "attachment") + '; filename="' + filename + (preview ? '.png"' : '.pdf"'),
    },
  });
}
