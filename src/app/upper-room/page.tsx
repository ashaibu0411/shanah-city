import type { Metadata } from "next";
import { UpperRoomGuide } from "@/components/upper-room/UpperRoomGuide";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Upper Room prayer chain",
  description: "Shanah City seven-hour Upper Room prayer chain for Day 12 of Fasting and Praying into 2027.",
};

export default function UpperRoomPage() {
  return <UpperRoomGuide />;
}
