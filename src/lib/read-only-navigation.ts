import { AsyncLocalStorage } from "node:async_hooks";

// Only this request's navigation read opts out of legacy initialization/repair.
// Keep using the normal authorization helpers; do not create or repair permissions
// (or delete expired sessions) while computing navigation metadata.
const readOnlyNavigation = new AsyncLocalStorage<true>();

export function withReadOnlyNavigation<T>(run: () => T): T {
  return readOnlyNavigation.run(true, run);
}

export function isReadOnlyNavigation(): boolean {
  return readOnlyNavigation.getStore() === true;
}
