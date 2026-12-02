import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { MiracleWallSubpage } from "@/components/miracle-wall/MiracleWallSubpage";
import { miracleWallPilotUiEnabled } from "@/lib/miracle-wall-feature";

export const metadata = { title: "Miracle Wall — join in service | Shanah City" };
export const dynamic = "force-dynamic";

export default async function MiracleWallJoinPage() {
  if (!miracleWallPilotUiEnabled()) notFound();

  const base = process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://shanah-city.vercel.app";
  const submitUrl = `${base}/miracle-wall#share-request`;
  const qr = await QRCode.toDataURL(submitUrl, { width: 520, margin: 2, errorCorrectionLevel: "H" });

  return (
    <MiracleWallSubpage
      title="Join the Miracle Wall"
      lede="Scan during service to share a prayer request. A church account is not required."
    >
      <div className="flex flex-col items-start gap-5">
        <div className="rounded-2xl bg-white p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code for Miracle Wall prayer submission" width={280} height={280} />
        </div>
        <a href="/miracle-wall/submit" className="miracle-btn-primary">
          Share a prayer request
        </a>
      </div>
    </MiracleWallSubpage>
  );
}
