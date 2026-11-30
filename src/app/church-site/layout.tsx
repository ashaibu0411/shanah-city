import type { ReactNode } from "react";
import { Figtree, League_Spartan } from "next/font/google";
import { ChurchSiteFrame } from "@/components/church-site/ChurchSiteFrame";
import "./website.css";

const body = Figtree({ subsets: ["latin"], variable: "--church-body", display: "swap" });
const display = League_Spartan({ subsets: ["latin"], variable: "--church-display", display: "swap" });

export default function ChurchWebsiteLayout({ children }: { children: ReactNode }) {
  return <ChurchSiteFrame typography={`${body.variable} ${display.variable}`}>{children}</ChurchSiteFrame>;
}
