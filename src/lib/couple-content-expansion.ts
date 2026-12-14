import { DAILY_CONTENT } from "@/lib/couple-content/daily";
import { DATE_CONTENT } from "@/lib/couple-content/date";
import { DEEP_CONTENT } from "@/lib/couple-content/deep";
import { DEVOTION_CONTENT } from "@/lib/couple-content/devotion";
import { FAITH_CONTENT } from "@/lib/couple-content/faith";
import { FUN_CONTENT } from "@/lib/couple-content/fun";
import { INTIMACY_CONTENT } from "@/lib/couple-content/intimacy";
import { KNOW_CONTENT } from "@/lib/couple-content/know";
import { ROMANCE_CONTENT } from "@/lib/couple-content/romance";
import { ROMANCE_MORE } from "@/lib/couple-content/romance-more";

export const CONTENT_EXPANSION = [
  ...FUN_CONTENT,
  ...KNOW_CONTENT,
  ...DEEP_CONTENT,
  ...ROMANCE_CONTENT,
  ...ROMANCE_MORE,
  ...FAITH_CONTENT,
  ...DAILY_CONTENT,
  ...DATE_CONTENT,
  ...INTIMACY_CONTENT,
  ...DEVOTION_CONTENT,
];
