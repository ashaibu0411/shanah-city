import { site } from "@/lib/site";
import { ExternalLink } from "@/components/ui";

const platforms = [
  {
    id: "youtube",
    label: "YouTube",
    href: site.social.youtube,
    short: "YT",
  },
  ...site.social.facebook.map((account) => ({
    id: account.url,
    label: account.name,
    href: account.url,
    short: "FB",
  })),
  ...site.social.instagram.map((account) => ({
    id: account.url,
    label: account.handle,
    href: account.url,
    short: "IG",
  })),
];

type MediaSocialStripProps = {
  compact?: boolean;
};

export function MediaSocialStrip({ compact }: MediaSocialStripProps) {
  return (
    <div className={compact ? "space-y-2" : "space-y-2.5"}>
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-night-500 dark:text-sand-400">
        Follow Shanah City
      </p>
      <div className="flex flex-wrap gap-2">
        {platforms.map((platform) => (
          <ExternalLink
            key={platform.id}
            href={platform.href}
            aria-label={platform.label}
            className="media-v3-social inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-night-900 px-3 text-xs font-bold text-white ring-1 ring-night-900/10 transition hover:bg-night-800 dark:bg-night-800 dark:ring-white/10"
          >
            <span aria-hidden>{platform.short}</span>
            {!compact ? <span className="ml-2 hidden font-semibold sm:inline">{platform.label}</span> : null}
          </ExternalLink>
        ))}
      </div>
    </div>
  );
}