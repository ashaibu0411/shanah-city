type MobileTabIconProps = {
  name: "featured" | "home" | "live" | "devotions" | "messages" | "community" | "more";
  className?: string;
};

export function MobileTabIcon({ name, className = "h-5 w-5" }: MobileTabIconProps) {
  const shared = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (name) {
    case "featured":
      return (
        <svg {...shared}>
          <path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
        </svg>
      );
    case "home":
      return (
        <svg {...shared}>
          <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-8.5Z" />
        </svg>
      );
    case "live":
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
          <path d="M9.2 9.2a5 5 0 0 0 0 5.6M14.8 9.2a5 5 0 0 1 0 5.6" />
          <path d="M6.8 6.8a9 9 0 0 0 0 10.4M17.2 6.8a9 9 0 0 1 0 10.4" />
        </svg>
      );
    case "devotions":
      return (
        <svg {...shared}>
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
        </svg>
      );
    case "messages":
      return (
        <svg {...shared}>
          <path d="M21 12a8 8 0 0 1-8 8H7l-4 3V12a8 8 0 0 1 16 0Z" />
        </svg>
      );
    case "community":
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8 12h8" />
          <path d="M12 8v8" strokeWidth={2.2} />
        </svg>
      );
    case "more":
      return (
        <svg {...shared}>
          <circle cx="6" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="18" cy="12" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}

export function navHrefToTabIcon(href: string): MobileTabIconProps["name"] | null {
  switch (href) {
    case "/featured":
      return "featured";
    case "/":
      return "home";
    case "/live":
      return "live";
    case "/devotions":
      return "devotions";
    case "/community":
      return "community";
    case "/messages":
      return "messages";
    default:
      return null;
  }
}
