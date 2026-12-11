import type { PrismaClient } from "@prisma/client";

/**
 * Synthetic stand-in used only when MARRIAGE_E2E_ISOLATED=1.
 * List queries are empty. Nothing here reads production data or opens a database connection.
 */
function fixtureId(args: unknown) {
  if (!args || typeof args !== "object") return null;
  const id = (args as { where?: { id?: unknown } }).where?.id;
  return typeof id === "string" && id.startsWith("theme-qa-") ? id : null;
}

function fixtureRow(id: string) {
  const now = "2026-12-10T18:00:00.000Z";
  return {
    id,
    name: "Synthetic Member",
    title: "Synthetic record",
    status: "active",
    userId: "theme-qa-leader",
    createdAt: now,
    updatedAt: now,
  };
}

function isolatedModel() {
  return new Proxy(
    {},
    {
      get(_target, property) {
        if (property === "then") return undefined;
        const name = String(property);
        if (name === "findMany" || name === "groupBy") return async () => [];
        if (name === "findFirst" || name === "findUnique") {
          return async (args?: unknown) => {
            const id = fixtureId(args);
            return id ? fixtureRow(id) : null;
          };
        }
        if (name === "findFirstOrThrow" || name === "findUniqueOrThrow") {
          return async () => {
            throw new Error("Synthetic isolated record was not found.");
          };
        }
        if (name === "count") return async () => 0;
        if (name === "aggregate") {
          return async () => ({ _count: { _all: 0 }, _sum: {}, _avg: {}, _min: {}, _max: {} });
        }
        if (name === "create" || name === "update" || name === "upsert") {
          return async (args?: { data?: Record<string, unknown> }) => ({
            id: "theme-qa-synthetic",
            ...(args?.data ?? {}),
          });
        }
        if (name === "createMany" || name === "updateMany" || name === "deleteMany") return async () => ({ count: 0 });
        if (name === "delete") return async () => ({ id: "theme-qa-synthetic" });
        return async () => undefined;
      },
    },
  );
}

export function createIsolatedPrismaStub() {
  const stub = new Proxy({} as PrismaClient, {
    get(_target, property) {
      if (property === "then") return undefined;
      const name = String(property);
      if (name === "$disconnect" || name === "$connect" || name === "$on" || name === "$use" || name === "$extends") {
        return async () => undefined;
      }
      if (name === "$transaction") {
        return async (input: unknown) => {
          if (typeof input === "function") return (input as (client: PrismaClient) => unknown)(stub);
          if (Array.isArray(input)) return Promise.all(input);
          return [];
        };
      }
      if (name === "$queryRaw" || name === "$queryRawUnsafe" || name === "$executeRaw" || name === "$executeRawUnsafe") {
        return async () => [];
      }
      return isolatedModel();
    },
  });
  return stub;
}
