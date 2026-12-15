import { promises as fs } from "fs";
import path from "path";

export type DashboardLayoutRow = {
  id: string;
  userId: string;
  orderJson: string;
  hiddenJson: string;
  updatedAt: string;
};

const FILE = path.join(process.cwd(), "data", "couple-dashboard-layout.json");

async function readAll() {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as DashboardLayoutRow[];
  } catch {
    return [];
  }
}

async function writeAll(rows: DashboardLayoutRow[]) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(rows));
}

export async function getDashboardLayout(userId: string) {
  return (await readAll()).find((row) => row.userId === userId) ?? null;
}

export async function saveDashboardLayout(row: DashboardLayoutRow) {
  const rows = await readAll();
  const index = rows.findIndex((item) => item.userId === row.userId);
  if (index >= 0) rows[index] = row;
  else rows.push(row);
  await writeAll(rows);
  return row;
}
