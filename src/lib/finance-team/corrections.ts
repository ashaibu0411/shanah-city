export type CorrectionPlan = {
  deltaCents: number;
  nextStatus: "verified" | "reversed";
  effectiveCents: number;
};

export function planCorrection(input: {
  originalCents: number;
  priorDeltaCents: number;
  kind: "reversal" | "adjustment";
  nextAmountCents?: number;
}): CorrectionPlan | { error: string } {
  const current = input.originalCents + input.priorDeltaCents;
  if (current < 0) return { error: "This contribution is already fully reversed." };
  if (input.kind === "reversal") {
    return { deltaCents: -current, nextStatus: "reversed", effectiveCents: 0 };
  }
  if (!Number.isInteger(input.nextAmountCents) || (input.nextAmountCents ?? 0) < 0) {
    return { error: "Enter the corrected amount." };
  }
  const delta = input.nextAmountCents! - current;
  if (delta === 0) return { error: "The corrected amount matches the current amount." };
  return {
    deltaCents: delta,
    nextStatus: input.nextAmountCents === 0 ? "reversed" : "verified",
    effectiveCents: input.nextAmountCents!,
  };
}

export function effectiveContributionCents(originalCents: number, deltas: number[]): number {
  return originalCents + deltas.reduce((total, delta) => total + delta, 0);
}
