export type {
  Card,
  CardOption,
  BooleanCard,
  BooleanCardOption,
  AnswerCard,
  AnswerCardOption,
  ChoiceCard,
  ChoiceCardOption,
  Dataset,
} from "./types";
export {
  isAnswerCard,
  isAnswerCardOption,
  isChoiceCard,
  isChoiceCardOption,
  scoresOnTap,
  optionReveal,
} from "./types";
import type { Card, Dataset } from "./types";

import originalDatasetJson from "./original_dataset.json";
import argentinaDatasetJson from "./argentina_dataset.json";

// Registry of playable datasets keyed by id. Add a theme by adding one entry
// here (and its label to DECK_LABELS in src/i18n/strings.ts) — DatasetKey and
// the card lookup derive from this automatically.
export const DATASETS = {
  original: (originalDatasetJson as Dataset).cards,
  argentina: (argentinaDatasetJson as Dataset).cards,
} satisfies Record<string, Card[]>;

export type DatasetKey = keyof typeof DATASETS;

export const ALL_CARDS: Card[] = Object.values(DATASETS).flat();
