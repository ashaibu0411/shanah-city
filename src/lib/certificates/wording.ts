import {
  DEFAULT_OFFICIANT_NAME,
  DEFAULT_OFFICIANT_TITLE,
  DEFAULT_WORDING,
  SENIOR_PASTOR_SIGNATURE_NAME,
  type BabyDedicationDraft,
  type CertificateWording,
  type SignatureRole,
} from "@/lib/certificates/types";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function denverToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Denver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function cleanName(value: string) {
  return value.replace(/[\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim();
}

export function formatCertificateDate(iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const month = MONTHS[Number(match[2]) - 1];
  const day = Number(match[3]);
  if (!month || day < 1 || day > 31) return iso;
  return `${month} ${day}, ${match[1]}`;
}

export function joinNames(names: string[]) {
  const clean = names.map(cleanName).filter(Boolean);
  if (clean.length <= 1) return clean[0] ?? "";
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(", ")}, and ${clean[clean.length - 1]}`;
}

export function presentedBy(input: Pick<BabyDedicationDraft, "fatherName" | "motherName" | "guardianName">) {
  const parents = [cleanName(input.fatherName), cleanName(input.motherName)].filter(Boolean);
  const guardian = cleanName(input.guardianName);
  return joinNames(guardian ? [...parents, guardian] : parents);
}

export function presentationKind(input: Pick<BabyDedicationDraft, "fatherName" | "motherName" | "guardianName">) {
  const parents = [cleanName(input.fatherName), cleanName(input.motherName)].filter(Boolean).length;
  const guardian = Boolean(cleanName(input.guardianName));
  if (parents === 2 && guardian) return "parents-and-guardian";
  if (parents === 2) return "two-parents";
  if (parents === 1 && guardian) return "parent-and-guardian";
  if (parents === 1) return "one-parent";
  if (guardian) return "guardian";
  return "child-only";
}

export function dedicationParagraphs(input: BabyDedicationDraft, wording: CertificateWording = input.wording) {
  const names = presentedBy(input);
  const presentation = wording.presentation.trim();
  const by = names
    ? `${presentation} ${names}`
    : presentation.replace(/\s+by$/i, "");
  return [
    wording.certifyLine.trim(),
    by,
    `On ${formatCertificateDate(input.dedicationDate)}, at Shanah City Church,`,
    wording.commitment.trim(),
  ];
}

export function signatureLines(input: BabyDedicationDraft) {
  const enabled = new Set(input.signatures);
  const father = cleanName(input.fatherName);
  const mother = cleanName(input.motherName);
  const guardian = cleanName(input.guardianName);
  const parents = [father, mother].filter(Boolean);
  const lines: { role: SignatureRole; label: string; name: string }[] = [];
  if (enabled.has("senior_pastor")) {
    lines.push({ role: "senior_pastor", label: "Senior Pastor", name: SENIOR_PASTOR_SIGNATURE_NAME });
  }
  if (enabled.has("officiant")) {
    lines.push({
      role: "officiant",
      label: "Officiating minister",
      name: cleanName(input.officiantName) || DEFAULT_OFFICIANT_NAME,
    });
  }
  if (enabled.has("father") && father) lines.push({ role: "father", label: "Father", name: father });
  if (enabled.has("mother") && mother) lines.push({ role: "mother", label: "Mother", name: mother });
  if (enabled.has("guardian")) {
    const separateParents = enabled.has("father") || enabled.has("mother");
    const names = separateParents ? [guardian].filter(Boolean) : [...parents, guardian].filter(Boolean);
    const label = separateParents
      ? "Parent or guardian"
      : parents.length === 2
        ? "Parents"
        : parents.length === 1
          ? "Parent"
          : "Guardian";
    if (names.length) lines.push({ role: "guardian", label, name: joinNames(names) });
  }
  const godparents = cleanName(input.godparentNames);
  if (enabled.has("godparent") && godparents) {
    lines.push({ role: "godparent", label: "Godparent", name: godparents });
  }
  return lines;
}

export function defaultDraft(now = new Date()): BabyDedicationDraft {
  return {
    childName: "",
    fatherName: "",
    motherName: "",
    guardianName: "",
    godparentNames: "",
    dedicationDate: denverToday(now),
    officiantName: DEFAULT_OFFICIANT_NAME,
    officiantTitle: DEFAULT_OFFICIANT_TITLE,
    notes: "",
    paper: "letter",
    mode: "complete",
    alignment: {
      offsetXMm: 0,
      offsetYMm: 0,
      marginTopMm: 16,
      marginBottomMm: 14,
      marginLeftMm: 16,
      marginRightMm: 16,
      logoHeightMm: 18,
      scale: 1,
    },
    wording: { ...DEFAULT_WORDING },
    signatures: ["senior_pastor", "guardian"],
    memberUserId: null,
    familyMemberId: null,
  };
}

export function certificateFilename(childName: string, dedicationDate: string) {
  const slug = cleanName(childName)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "child";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dedicationDate) ? dedicationDate : denverToday();
  return `baby-dedication-${slug}-${date}.pdf`;
}

export function makeReference(dedicationDate: string, token: string) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(dedicationDate) ? dedicationDate.replace(/-/g, "") : "undated";
  const suffix = token.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase().padEnd(4, "X");
  return `BD-${day}-${suffix}`;
}
