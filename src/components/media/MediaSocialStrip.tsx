import { site } from "@/lib/site";
import { ExternalLink } from "@/components/ui";

const platforms = [
  {
    id: "youtube",
    label: "YouTube",
    href: site.social.youtube,
    icon: "youtube" as const,
  },
  ...site.social.facebook.map((account) => ({
    id: account.url,
    label: account.name,
    href: account.url,
    icon: "facebook" as const,
  })),
  ...site.social.instagram.map((account) => ({
    id: account.url,
    label: account.handle,
    href: account.url,
    icon: "instagram" as const,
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
            aria-label={`${platform.label}${platform.icon === "youtube" ? "" : ` on ${platform.icon === "facebook" ? "Facebook" : "Instagram"}`}`}
            className="media-v3-social media-action"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              {platform.icon === "youtube" ? (
                <path fillRule="evenodd" d="M22 8a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h14a3 3 0 0 0 3-3V8ZM10 8.5 16 12l-6 3.5v-7Z" />
              ) : platform.icon === "facebook" ? (
                <path d="M14 22v-9h3l.5-3H14V8c0-1 .4-2 2-2h2V3.3a17 17 0 0 0-2.6-.3C12.7 3 11 4.7 11 7.7V10H8v3h3v9h3Z" />
              ) : (
                <g fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.4" cy="6.8" r=".9" fill="currentColor" stroke="none" />
                </g>
              )}
            </svg>
            {!compact ? <span className="ml-2 hidden font-semibold sm:inline">{platform.label}</span> : null}
          </ExternalLink>
        ))}
      </div>
    </div>
  );
}