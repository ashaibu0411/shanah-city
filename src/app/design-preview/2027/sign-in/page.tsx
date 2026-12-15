import type { Metadata } from "next";
import { SignInPreview } from "@/components/design-preview/SignInPreview";

export const metadata: Metadata = { title: "Sign-in preview" };

export default function SignInPreviewPage() {
  return <SignInPreview />;
}