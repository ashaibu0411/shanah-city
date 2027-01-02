import type { ReactNode } from "react";
import { headers } from "next/headers";
import { ChurchSiteFrame } from "@/components/church-site/ChurchSiteFrame";
import "./website.css";
import "./visitor.css";
import "./website-v4-interior.css";

export default async function ChurchWebsiteLayout({ children }: { children: ReactNode }) {
  const headerStore = await headers();
  const darkHeader = headerStore.get("x-shanah-dark-header") === "1";
  return (
    <>
      <link rel="preload" as="font" type="font/woff2" href="/fonts/shanah/league-spartan-latin.woff2" crossOrigin="anonymous" />
      <ChurchSiteFrame
        typography="shanah-church-fonts"
        headerClassName={darkHeader ? "church-header--dark" : undefined}
      >
        {children}
      </ChurchSiteFrame>
    </>
  );
}
