import type { Metadata } from "next";
import { MemberPreview } from "@/components/design-preview/MemberPreview";

export const metadata: Metadata = { title: "Member home preview" };

export default function MemberPreviewPage() {
  return <MemberPreview />;
}
