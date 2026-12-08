export const ANEDOT_CHECKOUT_STORAGE_KEY = "shanah-anedot-checkout";

export function anedotCheckoutStorageKey() {
  return ANEDOT_CHECKOUT_STORAGE_KEY;
}

export type AnedotReturnStatus =
  | { status: "pending" }
  | {
      status: "confirmed";
      amountCents: number;
      fund: string;
      givenOn: string;
      referenceTail: string;
      categoryLabel: string | null;
      feeCents: number | null;
      chargedCents: number | null;
      feeCovered: boolean;
    };

export type AnedotReturnView = AnedotReturnStatus & { watch: boolean };
