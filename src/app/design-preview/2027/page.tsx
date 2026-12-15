import type { Metadata } from "next";
import { HomePreview } from "@/components/design-preview/HomePreview";

export const metadata: Metadata = {
  title: "Public homepage preview",
};

export default function DesignPreviewHomePage() {
  return <HomePreview />;
}
