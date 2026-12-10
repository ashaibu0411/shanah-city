"use client";

import { Button } from "@/components/ui";

export function SaveActionButton({
  dirty,
  saving,
  persisted,
  onClick,
  saveLabel,
  savedLabel,
  className = "",
}: {
  dirty: boolean;
  saving: boolean;
  persisted: boolean;
  onClick: () => void;
  saveLabel: string;
  savedLabel: string;
  className?: string;
}) {
  const showSaved = persisted && !dirty && !saving;
  return (
    <Button type="button" onClick={onClick} disabled={saving || !dirty} className={className}>
      {saving ? "Saving…" : showSaved ? `✓ ${savedLabel}` : saveLabel}
    </Button>
  );
}
