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
      <p className="media-muted font-semibold">
        Follow Shanah City
      </p>
      <div className="flex flex-wrap gap-2">
        {platforms.map((platform) => (
          <ExternalLink
            key={platform.id}
            href={platform.href}
            aria-label={platform.label}
            className="media-v3-social media-action"
          >
            <span aria-hidden>{platform.short}</span>
            {!compact ? <span className="ml-2 hidden font-semibold sm:inline">{platform.label}</span> : null}
          </ExternalLink>
        ))}
      </div>
    </div>
  );
}