import assert from "node:assert/strict";
import {
  computeAskShepherdAccessSync,
  isApprovedMinistryLeader,
  type AskShepherdAccessSyncInput,
} from "../src/lib/ask-shepherd-access-server";
import { ASK_SHEPHERD_DEPARTMENT_MAP, parseAskShepherdDepartmentKey } from "../src/lib/ask-shepherd-departments";

const dept = ASK_SHEPHERD_DEPARTMENT_MAP.worship;

function base(
  partial: Partial<AskShepherdAccessSyncInput> & Pick<AskShepherdAccessSyncInput, "userId">,
): AskShepherdAccessSyncInput {
  return {
    department: dept,
    seniorPastorUserId: null,
    associatePastorUserId: null,
    worshipGroup: null,
    explicitGrantActive: false,
    ...partial,
  };
}

const worshipGroup = {
  memberIds: ["m1", "lead1", "asst1"],
  adminIds: ["lead1"],
  assistantAdminIds: ["asst1"],
};

assert.equal(
  computeAskShepherdAccessSync(base({ userId: "sp", seniorPastorUserId: "sp" }))?.accessReason,
  "pastoral_oversight",
);
assert.equal(
  computeAskShepherdAccessSync(base({ userId: "ap", associatePastorUserId: "ap" }))?.accessReason,
  "pastoral_oversight",
);
assert.equal(
  computeAskShepherdAccessSync(base({ userId: "lead1", worshipGroup }))?.accessReason,
  "worship_leader_or_assistant",
);
assert.equal(
  computeAskShepherdAccessSync(base({ userId: "asst1", worshipGroup }))?.accessReason,
  "worship_leader_or_assistant",
);
assert.equal(computeAskShepherdAccessSync(base({ userId: "m1", worshipGroup })), null, "plain member denied");
assert.equal(
  computeAskShepherdAccessSync(
    base({ userId: "mediaLead", worshipGroup: { memberIds: ["m1"], adminIds: ["lead1"], assistantAdminIds: [] } }),
  ),
  null,
  "leader not in worship roster denied",
);
assert.equal(computeAskShepherdAccessSync(base({ userId: "other", worshipGroup })), null);
assert.equal(
  computeAskShepherdAccessSync(
    base({ userId: "granted", worshipGroup: { memberIds: ["granted"], adminIds: [], assistantAdminIds: [] }, explicitGrantActive: true }),
  )?.accessReason,
  "explicit_grant",
);

const leadership = ASK_SHEPHERD_DEPARTMENT_MAP.leadership;
const group = (id: string, memberIds: string[], adminIds: string[] = [], assistantAdminIds: string[] = [], isSystem = true) =>
  ({ id, memberIds, adminIds, assistantAdminIds, isSystem });
const groups = [
  group("group-leaders", ["approved"]),
  group("group-men-legacy", ["head", "assistant", "ordinary"], ["head"], ["assistant"]),
  group("group-finance", ["financeLead", "counter"], ["financeLead"]),
  group("group-random", ["selfAppointed"], ["selfAppointed"], [], false),
  group("group-admin", ["admin"], ["admin"]),
  group("group-kids", ["ordinary"], ["staleHead"]),
];
for (const userId of ["approved", "head", "assistant", "financeLead"]) {
  assert.equal(isApprovedMinistryLeader(userId, groups), true);
  assert.equal(computeAskShepherdAccessSync(base({ userId, department: leadership, ministryLeader: true }))?.accessReason, "ministry_leader");
  assert.equal(computeAskShepherdAccessSync(base({ userId, ministryLeader: true })), null, "general leaders cannot enter worship");
}
for (const userId of ["ordinary", "counter", "selfAppointed", "admin", "staleHead", "outsider"]) {
  assert.equal(isApprovedMinistryLeader(userId, groups), false);
  assert.equal(computeAskShepherdAccessSync(base({ userId, department: leadership })), null);
}
assert.equal(isApprovedMinistryLeader("head", [group("group-men-legacy", ["head"])]), false, "demotion revokes general access");
assert.equal(isApprovedMinistryLeader("approved", [group("group-leaders", [])]), false, "removal revokes access");
assert.equal(computeAskShepherdAccessSync(base({ userId: "ordinary", department: leadership, explicitGrantActive: true }))?.accessReason, "explicit_grant");
assert.equal(leadership.temperamentDepartmentKey, null);
assert.equal(parseAskShepherdDepartmentKey("constructor"), null);

const finance = ASK_SHEPHERD_DEPARTMENT_MAP["finance-guide"];
assert.equal(computeAskShepherdAccessSync(base({ userId: "counter", department: finance, financeGuideAllowed: true }))?.accessReason, "finance_team");
assert.equal(computeAskShepherdAccessSync(base({ userId: "counter", department: finance })), null);
assert.equal(computeAskShepherdAccessSync(base({ userId: "counter", department: leadership, financeGuideAllowed: true })), null);
assert.equal(computeAskShepherdAccessSync(base({ userId: "counter", financeGuideAllowed: true })), null);
assert.equal(computeAskShepherdAccessSync(base({ userId: "ordinary", department: finance, explicitGrantActive: true })), null);
assert.equal(finance.temperamentDepartmentKey, null);
console.log("ask-shepherd-access.test.ts OK");
