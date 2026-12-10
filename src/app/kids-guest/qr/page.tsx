import { KidsPageFrame } from "@/components/kids/KidsPageFrame";
import { ShareGuestQR } from "@/components/guest/ShareGuestQR";
import QRCode from "qrcode";
import Link from "next/link";

export const metadata = { title: "Shanah Kids guest QR | Shanah City" };
export const dynamic = "force-dynamic";

export default async function KidsGuestQRPage() {
  const qr = await QRCode.toDataURL("https://shanahcity.org/kids-guest", { width: 520, margin: 2, errorCorrectionLevel: "H" });
  return (
    <KidsPageFrame title="Guest arrival">
    <main className="mx-auto max-w-xl text-center">
      <p className="text-slate-600 dark:text-slate-300">Scan to let the welcome team know you are here. No app download or account is needed. Please see a teacher to complete secure child check-in.</p>
      <div className="mx-auto mt-6 w-fit rounded-2xl bg-white p-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="QR code to open Shanah Kids guest arrival form" width={320} height={320} />
      </div>
      <p className="mt-4 font-mono text-sm">shanahcity.org/kids-guest</p>
      <ShareGuestQR url="https://shanahcity.org/kids-guest" label="Shanah Kids Guest Arrival" />
      <Link href="/kids-guest" className="mt-5 inline-flex min-h-12 items-center rounded-xl bg-[#1a2240] px-6 font-semibold text-white">Open guest form</Link>
    </main>
    </KidsPageFrame>
  );
}
