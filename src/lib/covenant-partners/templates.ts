import type { ReminderKind } from "@/lib/covenant-partners/logic";

export const COVENANT_TEMPLATES: Record<string, string> = {
  welcome: `Dear [First Name],

Welcome to the Covenant Partners family of Shanah City.

Your monthly partnership is a voluntary commitment to stand with the vision of this church. You can review your own partnership privately in the Shanah City app.

With love and appreciation,

Apostle Zaq Nombre`,
  month_open: `Dear [First Name],

A new month has begun. Thank you for walking with Shanah City as a Covenant Partner in [Month].

Your partnership helps us build a stronger church and reach more lives. You can review your partnership privately in the Shanah City app.

With love and appreciation,

Apostle Zaq Nombre`,
  gentle: `Hello [First Name],

This is a gentle reminder regarding your Covenant Partnership commitment for [Month].

We deeply appreciate your continued commitment to the vision of Shanah City. Your partnership makes a meaningful difference in the work God has entrusted to us.

You can conveniently fulfill your commitment through the Shanah City app.

God bless you abundantly!`,
  personalized: `Hello [First Name],

This is a gentle reminder regarding your Covenant Partnership commitment for [Month].

We deeply appreciate your continued commitment to the vision of Shanah City. Your partnership makes a meaningful difference in the work God has entrusted to us.

You can conveniently fulfill your commitment through the Shanah City app.

God bless you abundantly!`,
  month_end: `Hello [First Name],

As [Month] draws to a close, this is a gentle reminder regarding your Covenant Partnership commitment.

We are grateful for your place in this church family. You can review your partnership privately in the Shanah City app.

God bless you abundantly!`,
  preferred: `Hello [First Name],

This is a gentle reminder regarding your Covenant Partnership commitment for [Month], around the giving date you chose.

You can conveniently fulfill your commitment through the Shanah City app.

God bless you abundantly!`,
  partial: `Hello [First Name],

Thank you for your contribution toward your Covenant Partnership commitment for [Month].

We sincerely appreciate your generosity and continued support of the vision.

You can review your partnership progress privately in the Shanah City app.

God bless you!`,
  fulfilled: `Dear [First Name],

Thank you for fulfilling your Covenant Partnership commitment for [Month].

Your faithfulness, generosity and sacrifice are helping us build a stronger church, reach more lives and advance the Kingdom of God.

I pray that God will continually increase you, establish the work of your hands and supply all your needs.

Thank you for standing with the vision of Shanah City.

With love and appreciation,

Apostle Zaq Nombre`,
  anniversary: `Dear [First Name],

Today marks another year of your Covenant Partnership with Shanah City.

Thank you for standing with this church family. Your partnership is a gift to the vision God has entrusted to us.

With love and appreciation,

Apostle Zaq Nombre`,
  quarterly: `Dear [First Name],

Thank you for another season of Covenant Partnership with Shanah City.

Your steady support helps us care for people, strengthen the church, and carry the vision forward.

With love and appreciation,

Apostle Zaq Nombre`,
  annual: `Dear [First Name],

As this year closes, thank you for your Covenant Partnership with Shanah City.

Your faithfulness has helped us build a stronger church and reach more lives. I am grateful you stand with this vision.

With love and appreciation,

Apostle Zaq Nombre`,
};

export const PUSH_TITLES: Record<string, string> = {
  welcome: "Welcome, Covenant Partner",
  month_open: "A new month with Shanah City",
  gentle: "Covenant Partnership",
  personalized: "Covenant Partnership",
  month_end: "Covenant Partnership",
  preferred: "Covenant Partnership",
  partial: "Thank you",
  fulfilled: "Thank you",
  anniversary: "Happy partnership anniversary",
  quarterly: "Thank you for this season",
  annual: "Thank you for this year",
  team_followup: "Covenant Partners follow-up",
};

export function pushBody(kind: ReminderKind | string) {
  if (kind === "team_followup") return "Some Covenant Partners need a personal follow-up. Open Finance to review.";
  if (kind === "fulfilled" || kind === "partial") return "A note of thanks is waiting in your Covenant Partnership.";
  return "A private note about your Covenant Partnership is waiting in the app.";
}

export function templateFor(kind: string) {
  return COVENANT_TEMPLATES[kind] ?? COVENANT_TEMPLATES.gentle;
}
