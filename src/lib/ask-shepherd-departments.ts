import { LEADERS_GROUP_ID } from "@/lib/church-groups";
import { WORSHIP_GROUP_ID } from "@/lib/worship-types";

export const ASK_SHEPHERD_DEPARTMENTS = ["worship", "leadership", "finance-guide"] as const;
export type AskShepherdDepartmentKey = (typeof ASK_SHEPHERD_DEPARTMENTS)[number];

export type AskShepherdDepartmentDef = {
  key: AskShepherdDepartmentKey;
  groupId: string;
  label: string;
  /** Matches TemperamentShepherding department keys for shared context. */
  temperamentDepartmentKey: "worship" | null;
};

export const ASK_SHEPHERD_DEPARTMENT_MAP: Record<AskShepherdDepartmentKey, AskShepherdDepartmentDef> =
  {
    worship: {
      key: "worship",
      groupId: WORSHIP_GROUP_ID,
      label: "Shanah Worship",
      temperamentDepartmentKey: "worship",
    },
    "finance-guide": {
      key: "finance-guide",
      groupId: "group-finance",
      label: "Finance App Guide",
      temperamentDepartmentKey: null,
    },
    leadership: {
      key: "leadership",
      groupId: LEADERS_GROUP_ID,
      label: "Ministry Leadership",
      temperamentDepartmentKey: null,
    },
  };

export function parseAskShepherdDepartmentKey(value: string): AskShepherdDepartmentDef | null {
  if (Object.prototype.hasOwnProperty.call(ASK_SHEPHERD_DEPARTMENT_MAP, value)) {
    return ASK_SHEPHERD_DEPARTMENT_MAP[value as AskShepherdDepartmentKey];
  }
  return null;
}
