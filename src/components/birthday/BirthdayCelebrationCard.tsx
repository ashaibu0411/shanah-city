import { BIRTHDAY_HEADING, celebrationInitials } from "@/lib/birthday-center";

export function BirthdayCelebrationCard({
  name,
  message,
  invitation,
  photoUrl,
}: {
  name: string;
  message: string;
  invitation: string;
  photoUrl?: string | null;
}) {
  const initials = celebrationInitials(name);
  return (
    <section
      className="overflow-hidden rounded-2xl border border-[#c9a66b]/60 bg-[#f7f4ee] text-[#1a2240] dark:border-[#c9a66b]/40 dark:bg-[#10264a] dark:text-[#f8f7f4]"
      aria-label={`Birthday celebration for ${name}`}
    >
      <div className="border-b border-[#c9a66b]/50 px-4 py-3 text-center">
        <p className="font-display text-[0.72rem] font-semibold tracking-[0.16em] text-[#7a6233] dark:text-[#c9a66b]">
          {BIRTHDAY_HEADING}
        </p>
      </div>
      <div className="flex flex-col items-center px-5 py-6 text-center">
        {photoUrl ? (
          <img src={photoUrl} alt="" className="h-24 w-24 rounded-full object-cover ring-2 ring-[#c9a66b]" />
        ) : (
          <div
            className="flex h-24 w-24 items-center justify-center rounded-full bg-[#10264a] font-display text-2xl text-[#c9a66b] ring-2 ring-[#c9a66b]/70"
            aria-hidden
          >
            {initials}
          </div>
        )}
        <h3 className="mt-4 font-display text-[1.85rem] font-semibold leading-tight">{name}</h3>
        <p className="mt-3 max-w-md text-sm leading-relaxed">{message}</p>
        <p className="mt-4 max-w-md text-sm font-medium text-[#6d5730] dark:text-[#c9a66b]">{invitation}</p>
      </div>
    </section>
  );
}
