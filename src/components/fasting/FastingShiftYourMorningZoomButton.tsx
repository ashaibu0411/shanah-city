import { fastingGuideZoomJoinPath } from "@/lib/fasting-guide-notify-payload";

type Props = {
  className?: string;
};

export function FastingShiftYourMorningZoomButton({ className = "" }: Props) {
  return (
    <a
      href={fastingGuideZoomJoinPath()}
      className={`inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-clay-500 px-5 py-3.5 text-center text-base font-bold text-white shadow-md transition hover:bg-clay-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay-500 sm:w-auto ${className}`}
    >
      Join Shift Your Morning on Zoom
    </a>
  );
}