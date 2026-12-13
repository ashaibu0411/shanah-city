export const CERTIFICATE_TYPES = [
  { key: "baby_dedication", label: "Baby Dedication Certificate", ready: true },
  { key: "baptism", label: "Baptism", ready: false },
  { key: "membership", label: "Membership", ready: false },
  { key: "marriage_blessing", label: "Marriage Blessing", ready: false },
  { key: "ordination", label: "Ordination", ready: false },
  { key: "frontliners_training", label: "FrontLiners Training", ready: false },
  { key: "appreciation", label: "Appreciation", ready: false },
] as const;

export type CertificateTypeKey = (typeof CERTIFICATE_TYPES)[number]["key"];

export const PAPER_SIZES = ["letter", "a4", "tenByEight"] as const;
export type PaperSize = (typeof PAPER_SIZES)[number];

export const PRINT_MODES = ["complete", "preprinted"] as const;
export type PrintMode = (typeof PRINT_MODES)[number];

export const SIGNATURE_ROLES = [
  "senior_pastor",
  "officiant",
  "father",
  "mother",
  "guardian",
  "godparent",
] as const;
export type SignatureRole = (typeof SIGNATURE_ROLES)[number];

export type CertificateWording = {
  certifyLine: string;
  presentation: string;
  commitment: string;
  scripture: string;
  scriptureRef: string;
  footer: string;
  footerRef: string;
};

export type PrintAlignment = {
  offsetXMm: number;
  offsetYMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  logoHeightMm: number;
  scale: number;
};

export type BabyDedicationDraft = {
  childName: string;
  fatherName: string;
  motherName: string;
  guardianName: string;
  godparentNames: string;
  dedicationDate: string;
  officiantName: string;
  officiantTitle: string;
  notes: string;
  paper: PaperSize;
  mode: PrintMode;
  alignment: PrintAlignment;
  wording: CertificateWording;
  signatures: SignatureRole[];
  memberUserId: string | null;
  familyMemberId: string | null;
};

export type CertificateSnapshot = BabyDedicationDraft & {
  reference: string;
  version: number;
  presentedBy: string;
  paragraphs: string[];
  signatureLines: { role: SignatureRole; label: string; name: string }[];
  renderedAt: string;
  /** Present on certificates issued with the refined artwork. */
  layoutVersion?: number;
};

export const DEFAULT_OFFICIANT_NAME = "Apostle Zaq Nombre";
export const DEFAULT_OFFICIANT_TITLE = "Senior Pastor, Shanah City";
export const SENIOR_PASTOR_SIGNATURE_NAME = "Apostle Zaq Nombre";

export const DEFAULT_WORDING: CertificateWording = {
  certifyLine: "This is to certify that",
  presentation: "Was lovingly presented and dedicated unto the Lord by",
  commitment: "committing to raise this precious child in the faith, knowledge and love of our Lord Jesus Christ.",
  scripture: "Lo, children are an heritage of the LORD: and the fruit of the womb is his reward.",
  scriptureRef: "Psalm 127:3 (KJV)",
  footer: "Changing lives to higher levels in God.",
  footerRef: "2 Corinthians 3:18",
};

export const OFFICIAL_LOGO_ASSET = "public/shanah-city-logo.png";

/** Artwork used for newly issued certificates. Preprinted reprints use this stationery alignment without a new reference. */
export const CERTIFICATE_LAYOUT_VERSION = 3;
