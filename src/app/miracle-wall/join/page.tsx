import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { miracleWallPilotUiEnabled } from "@/lib/miracle-wall-feature";

export const metadata = { title: "Miracle Wall — join in service | Shanah City" };
export const dynamic = "force-dynamic";

export default async function MiracleWallJoinPage() {
  if (!miracleWallPilotUiEnabled()) notFound();

  const base = process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://shanah-city.vercel.app";
  const submitUrl = `${base}/miracle-wall/submit`;
  const qr = await QRCode.toDataURL(submitUrl, { width: 520, margin: 2, errorCorrectionLevel: "H" });

  return (
    <main className="mx-auto max-w-2xl px-5 py-10 text-center">
      <p className="text-sm font-semibold text-clay-700">Shanah City · Prayer</p>
      <h1 className="mt-3 font-display text-3xl">Miracle Wall</h1>
      <p className="mx-auto mt-3 max-w-lg text-night-600">
        Scan to submit a prayer request during service.
      </p>
      <div className="mx-auto mt-7 w-fit rounded-2xl bg-white p-5 shadow-app-sm dark:bg-night-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="QR code for Miracle Wall prayer submission" width={320} height={320} />
      </div>
      <Link href="/miracle-wall/submit" className="mt-5 inline-block min-h-11 rounded-xl bg-clay-600 px-6 py-3 font-semibold text-white">
        Submit a prayer
      </Link>
    </main>
  );
}