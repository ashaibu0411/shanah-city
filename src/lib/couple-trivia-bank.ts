import bankJson from "@/lib/couple-trivia/bank.json";
import type { TriviaQuestionSeed } from "@/lib/couple-trivia-types";

export const TRIVIA_BANK = bankJson as TriviaQuestionSeed[];

export function triviaBankById(id: string) {
  return TRIVIA_BANK.find((item) => item.id === id) ?? null;
}
