import { clampAlignment } from "@/lib/certificates/paper";
import { PAPER_SIZES, PRINT_MODES, SIGNATURE_ROLES, type BabyDedicationDraft, type SignatureRole } from "@/lib/certificates/types";
import { cleanName, defaultDraft } from "@/lib/certificates/wording";

function limit(value: string, max: number, label: string) {
  if (cleanName(value).length > max) return `${label} must be ${max} characters or fewer.`;
  return "";
}

export function normalizeDraft(input: BabyDedicationDraft): BabyDedicationDraft {
  const signatures = input.signatures.filter((role): role is SignatureRole =>
    (SIGNATURE_ROLES as readonly string[]).includes(role),
  );
  return {
    ...input,
    childName: cleanName(input.childName),
    fatherName: cleanName(input.fatherName),
    motherName: cleanName(input.motherName),
    guardianName: cleanName(input.guardianName),
    godparentNames: cleanName(input.godparentNames),
    dedicationDate: input.dedicationDate.trim(),
    officiantName: cleanName(input.officiantName),
    officiantTitle: cleanName(input.officiantTitle),
    notes: input.notes.replace(/[\u0000-\u001f]/g, "").trim(),
    paper: input.paper,
    mode: input.mode,
    alignment: clampAlignment(input.alignment),
    wording: {
      certifyLine: cleanName(input.wording.certifyLine),
      presentation: cleanName(input.wording.presentation),
      commitment: cleanName(input.wording.commitment),
      scripture: input.wording.scripture.replace(/[\u0000-\u001f]/g, "").trim(),
      scriptureRef: cleanName(input.wording.scriptureRef),
      footer: cleanName(input.wording.footer),
      footerRef: cleanName(input.wording.footerRef),
    },
    signatures: signatures.length ? signatures : ["senior_pastor", "guardian"],
    memberUserId: input.memberUserId || null,
    familyMemberId: input.familyMemberId || null,
  };
}

export function parseDraft(value: unknown): BabyDedicationDraft | null {
  if (!value || typeof value !== "object") return null;
  const body = value as Record<string, unknown>;
  const wording = body.wording && typeof body.wording === "object" ? (body.wording as Record<string, unknown>) : {};
  const alignment = body.alignment && typeof body.alignment === "object" ? (body.alignment as Record<string, unknown>) : {};
  const base = defaultDraft();
  const paper = (PAPER_SIZES as readonly string[]).includes(String(body.paper)) ? (body.paper as BabyDedicationDraft["paper"]) : base.paper;
  const mode = (PRINT_MODES as readonly string[]).includes(String(body.mode)) ? (body.mode as BabyDedicationDraft["mode"]) : base.mode;
  const signatures = Array.isArray(body.signatures)
    ? body.signatures.filter((role): role is SignatureRole =>
        typeof role === "string" && (SIGNATURE_ROLES as readonly string[]).includes(role),
      )
    : base.signatures;
  return normalizeDraft({
    ...base,
    childName: String(body.childName ?? ""),
    fatherName: String(body.fatherName ?? ""),
    motherName: String(body.motherName ?? ""),
    guardianName: String(body.guardianName ?? ""),
    godparentNames: String(body.godparentNames ?? ""),
    dedicationDate: String(body.dedicationDate ?? base.dedicationDate),
    officiantName: String(body.officiantName ?? base.officiantName),
    officiantTitle: String(body.officiantTitle ?? base.officiantTitle),
    notes: String(body.notes ?? ""),
    paper,
    mode,
    alignment: clampAlignment(alignment),
    wording: {
      certifyLine: String(wording.certifyLine ?? base.wording.certifyLine),
      presentation: String(wording.presentation ?? base.wording.presentation),
      commitment: String(wording.commitment ?? base.wording.commitment),
      scripture: String(wording.scripture ?? base.wording.scripture),
      scriptureRef: String(wording.scriptureRef ?? base.wording.scriptureRef),
      footer: String(wording.footer ?? base.wording.footer),
      footerRef: String(wording.footerRef ?? base.wording.footerRef),
    },
    signatures,
    memberUserId: typeof body.memberUserId === "string" && body.memberUserId ? body.memberUserId : null,
    familyMemberId: typeof body.familyMemberId === "string" && body.familyMemberId ? body.familyMemberId : null,
  });
}

export function certificateIssueAllowed(sample: boolean) {
  return !sample;
}

export function validateDraft(input: BabyDedicationDraft) {
  const draft = normalizeDraft(input);
  if (!draft.childName) return "Enter the child's name.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.dedicationDate)) return "Choose a dedication date.";
  if (!draft.officiantName) return "Enter the officiating minister.";
  if (!(PAPER_SIZES as readonly string[]).includes(draft.paper)) return "Choose a paper size.";
  if (!(PRINT_MODES as readonly string[]).includes(draft.mode)) return "Choose a printing mode.";
  if (!draft.wording.certifyLine || !draft.wording.scripture || !draft.wording.scriptureRef) {
    return "Certificate wording needs the opening line and scripture.";
  }
  const checks = [
    limit(draft.childName, 120, "The child's name"),
    limit(draft.fatherName, 160, "The father's name"),
    limit(draft.motherName, 160, "The mother's name"),
    limit(draft.guardianName, 160, "The guardian's name"),
    limit(draft.godparentNames, 240, "Godparent names"),
    limit(draft.officiantName, 160, "The officiating minister"),
    limit(draft.notes, 2000, "Administrative notes"),
  ];
  return checks.find(Boolean) ?? "";
}
