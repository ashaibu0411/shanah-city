import { Suspense } from "react";
import { MessagesHub } from "@/components/messages/MessagesHub";
import "./messaging.css";

export default function MessagesPage() {
  return (
    <Suspense fallback={<p className="p-5 text-sm">Loading messages…</p>}>
      <MessagesHub />
    </Suspense>
  );
}
