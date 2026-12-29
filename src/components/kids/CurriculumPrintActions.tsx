"use client";

import { Button } from "@/components/ui";
import "./curriculum-print.css";

export function CurriculumPrintActions({ backHref, downloadHref }: { backHref: string; downloadHref?: string }) {
  return (
    <nav className="curriculum-print-actions" aria-label="Printable resource actions">
      <Button variant="secondary" className="min-h-11" href={backHref}>← Back to lesson</Button>
      <Button className="min-h-11" onClick={() => window.print()}>Print / save as PDF</Button>
      {downloadHref && <a className="curriculum-pdf-download" href={downloadHref}>Download PDF</a>}
      <p>{downloadHref ? "Download the original US Letter PDF for the sharpest printed coloring page." : "Choose your printer or Save as PDF in the print dialog."}</p>
    </nav>
  );
}
