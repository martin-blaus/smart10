import { OPTIONS_PER_CARD } from "../../data/types";
import type { Card } from "../../data";

const isText = (v: unknown) => typeof v === "string" && v.trim() !== "";

// Whether a card has everything a game needs from it. Takes unknown content:
// edited cards arrive from the database.
export function isPlayable(card: {
  type?: unknown;
  labels?: unknown;
  question: unknown;
  options: unknown;
}): card is Card {
  const { type, labels, question, options } = card;
  if (!isText(question) || !Array.isArray(options)) return false;
  return (
    options.length === OPTIONS_PER_CARD &&
    options.every((o: Record<string, unknown> | null) => {
      if (typeof o !== "object" || o === null || !isText(o.text)) return false;
      if (o.info !== undefined && typeof o.info !== "string") return false;
      if (type === "answer") return isText(o.answer);
      if (type === "choice") return Array.isArray(labels) && labels.includes(o.label);
      return typeof o.correct === "boolean";
    })
  );
}
