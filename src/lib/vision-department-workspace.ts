export type WorkspaceTask = { id: string; assigneeId: string; status: string; dueOn: string };
export function visibleWorkspaceTasks<T extends WorkspaceTask>(tasks: readonly T[], userId: string, owner: boolean): T[] {
  return tasks.filter(task => owner || task.assigneeId === userId);
}
export function workspaceTaskSummary(tasks: readonly WorkspaceTask[], today: string) {
  const completed = tasks.filter(task => task.status === "complete").length;
  const open = tasks.length - completed;
  const overdue = tasks.filter(task => task.status !== "complete" && task.dueOn < today).length;
  return { total: tasks.length, completed, open, overdue, percent: tasks.length ? Math.round(completed / tasks.length * 100) : null };
}
export function workspaceToday() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? "";
  return get("year") + "-" + get("month") + "-" + get("day");
}
export function workspaceDateLabel(day: string) {
  const [year, month, date] = day.split("-");
  return month + "/" + date + "/" + year;
}
