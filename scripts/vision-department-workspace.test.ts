import assert from "node:assert/strict";
import { visibleWorkspaceTasks, workspaceTaskSummary, workspaceDateLabel } from "../src/lib/vision-department-workspace.ts";
const rows = [
  { id: "a", assigneeId: "assigned", status: "complete", dueOn: "2027-01-01" },
  { id: "b", assigneeId: "other", status: "pending", dueOn: "2027-01-02" },
  { id: "c", assigneeId: "assigned", status: "pending", dueOn: "2027-01-03" },
  { id: "d", assigneeId: "assigned", status: "pending", dueOn: "2027-01-04" },
];
assert.deepEqual(visibleWorkspaceTasks(rows, "assigned", false).map(task => task.id), ["a","c","d"]);
assert.deepEqual(visibleWorkspaceTasks(rows, "unrelated", false), []);
assert.equal(visibleWorkspaceTasks(rows, "pastor", true).length, 4);
assert.deepEqual(workspaceTaskSummary(rows, "2027-01-03"), {total:4,completed:1,open:3,overdue:1,percent:25});
assert.deepEqual(workspaceTaskSummary([], "2027-01-03"), {total:0,completed:0,open:0,overdue:0,percent:null});
assert.equal(workspaceDateLabel("2027-01-02"), "01/02/2027");
console.log("Department workspace policy and metrics passed");
