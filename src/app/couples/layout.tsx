import { CouplesHubChrome } from "@/components/couples/CouplesHubDock";

export default function CouplesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <CouplesHubChrome />
      {children}
    </>
  );
}
