"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { GuestWorkspaceVariant } from "@/lib/follow-up-workspace-paths";

type FollowUpWorkspaceContextValue = {
  variant: GuestWorkspaceVariant;
};

const FollowUpWorkspaceContext = createContext<FollowUpWorkspaceContextValue>({ variant: "ministry" });

export function FollowUpWorkspaceProvider({
  variant,
  children,
}: {
  variant: GuestWorkspaceVariant;
  children: ReactNode;
}) {
  return (
    <FollowUpWorkspaceContext.Provider value={{ variant }}>{children}</FollowUpWorkspaceContext.Provider>
  );
}

export function useFollowUpWorkspace() {
  return useContext(FollowUpWorkspaceContext);
}