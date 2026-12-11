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
  const locked = saving || !dirty;
  return (
    <div className={className}>
      <Button
        type="button"
        aria-busy={saving}
        onClick={() => {
          if (!locked) onClick();
        }}
        disabled={locked}
      >
        {saving ? "Saving…" : saveLabel}
      </Button>
      {persisted && !dirty && !saving ? (
        <p className="mt-2 text-sm text-emerald-700" role="status">{savedLabel}</p>
      ) : null}
    </div>
  );
}
