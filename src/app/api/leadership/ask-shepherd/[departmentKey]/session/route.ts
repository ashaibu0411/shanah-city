import { NextResponse } from "next/server";
import { requireAskShepherdApiRequest } from "@/lib/ask-shepherd-route";
import { parseAskShepherdDepartmentKey } from "@/lib/ask-shepherd-departments";
import {
  assertNotAdminBypassingAskShepherd,
  canUseLeadershipAppGuide,
  resolveAskShepherdAccess,
} from "@/lib/ask-shepherd-access-server";
import { isAskShepherdAiConfigured } from "@/lib/ask-shepherd-ai-server";

const CATEGORIES = [
  { id: "communication", label: "Communication guidance" },
  { id: "team-challenges", label: "Team challenges" },
  { id: "leadership-development", label: "Leadership development" },
  { id: "conflict", label: "Conflict and repair" },
  { id: "volunteers", label: "Volunteer care" },
  { id: "general", label: "General" },
  { id: "app-guide", label: "App guide" },
] as const;

export async function GET(
  _request: Request,
  context: { params: Promise<{ departmentKey: string }> },
) {
  const gate = await requireAskShepherdApiRequest();
  if ("error" in gate && gate.error) return gate.error;
  const user = gate.user!;

  const { departmentKey } = await context.params;
  const def = parseAskShepherdDepartmentKey(departmentKey);
  if (!def) {
    return NextResponse.json({ error: "Department not available." }, { status: 404 });
  }

  try {
    await assertNotAdminBypassingAskShepherd(user);
    const access = await resolveAskShepherdAccess(user, def);
    if (!access) {
      return NextResponse.json({ error: "Not authorized for Ask Shepherd." }, { status: 403 });
    }

    const allowGuide = await canUseLeadershipAppGuide(user, access);
    return NextResponse.json({
      department: def,
      access,
      categories: def.key === "finance-guide" ? CATEGORIES.filter(category => category.id === "app-guide") : CATEGORIES.filter(category => category.id !== "app-guide" || allowGuide),
      aiConfigured: def.key !== "finance-guide" && isAskShepherdAiConfigured(),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Error";
    return NextResponse.json({ error: msg }, { status: 403 });
  }
}
