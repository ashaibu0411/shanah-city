import { CouplesHubChrome } from "@/components/couples/CouplesHubDock";
import { CouplesPushOpenBeacon } from "@/components/couples/CouplesPushOpenBeacon";

export default function CouplesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <CouplesPushOpenBeacon />
      <CouplesHubChrome />
      {children}
    </>
  );
}
