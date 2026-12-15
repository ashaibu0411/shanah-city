import { CALENDAR_GROUP_TABS } from "@/lib/church-groups";

export const SHANAH_WORSHIP_GROUP_ID = CALENDAR_GROUP_TABS.choir;

export const CHOIR_BRAND_TAGLINE = "One Sound. One Heart. One Presence.";

/** Replace with a dedicated choir hero asset when available. */
export const CHOIR_HERO_IMAGE_PATH = "/home/home-gallery-45.jpg";
/** Cropped worship photo for the choir home welcome banner (no overlay text). */
export const CHOIR_HOME_WELCOME_IMAGE_PATH = "/home/shanah-worship-welcome.jpg";

export const CHOIR_WORD_FOR_TEAM = {
  reference: "Psalm 100:2 (KJV)",
  text: "Serve the LORD with gladness: come before his presence with singing.",
};

/** Self-reported preparation tasks (availability is tracked separately). */
export const CHOIR_PREPARATION_TASK_ITEMS = [
  { id: "listen", label: "I have listened to the assigned songs." },
  { id: "practice", label: "I have practiced my vocal or instrumental parts." },
  { id: "notes", label: "I have reviewed the lyrics and rehearsal notes." },
] as const;

export const CHOIR_PREPARATION_ITEMS = [
  ...CHOIR_PREPARATION_TASK_ITEMS,
  { id: "availability", label: "I have confirmed my rehearsal availability." },
] as const;

export type ChoirPreparationItemId = (typeof CHOIR_PREPARATION_ITEMS)[number]["id"];
export type ChoirPreparationTaskId = (typeof CHOIR_PREPARATION_TASK_ITEMS)[number]["id"];

export const CHOIR_PREPARATION_TASK_IDS: ChoirPreparationTaskId[] = CHOIR_PREPARATION_TASK_ITEMS.map(
  (item) => item.id,
);

export function choirPlanKey(serviceDate: string, serviceTime: string) {
  return `${serviceDate}|${serviceTime}`;
}
