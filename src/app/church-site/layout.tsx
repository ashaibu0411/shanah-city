import type { ReactNode } from "react";
import { headers } from "next/headers";
import { Figtree, League_Spartan } from "next/font/google";
import { ChurchSiteFrame } from "@/components/church-site/ChurchSiteFrame";
import "./website.css";
import "./visitor.css";
import "./website-v4-interior.css";

const body = Figtree({ subsets: ["latin"], variable: "--church-body", display: "swap" });
const display = League_Spartan({ subsets: ["latin"], variable: "--church-display", display: "swap" });

export default async function ChurchWebsiteLayout({ children }: { children: ReactNode }) {
  const headerStore = await headers();
  const darkHeader = headerStore.get("x-shanah-dark-header") === "1";
  return (
    <ChurchSiteFrame
      typography={`${body.variable} ${display.variable}`}
      headerClassName={darkHeader ? "church-header--dark" : undefined}
    >
      {children}
    </ChurchSiteFrame>
  );
}
