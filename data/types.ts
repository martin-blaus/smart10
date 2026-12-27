// Dataset types. Content is Spanish; identifiers stay English.

// Shared by every option kind.
interface CardOptionBase {
  text: string;
  // Shown when the option is revealed (e.g. the actual figure). Optional.
  info?: string;
}

// Auto-validated option: tapping it is right or wrong on its own.
export interface BooleanCardOption extends CardOptionBase {
  correct: boolean;
}

// Self-judged option: `text` names a subject, `answer` is the hidden true
// answer the player must say out loud. The table decides if they got it.
export interface AnswerCardOption extends CardOptionBase {
  answer: string;
}

// Closed-label option: `label` is which of the card's `labels` this subject
// belongs to. Auto-validated once the player picks a label.
export interface ChoiceCardOption extends CardOptionBase {
  label: string;
}

export type CardOption = BooleanCardOption | AnswerCardOption | ChoiceCardOption;

interface CardBase {
  id: string;
  category: string;
  question: string;
}

// `type` omitted ⇒ "boolean", so existing datasets stay valid unchanged.
export interface BooleanCard extends CardBase {
  type?: "boolean";
  // Exactly 10 options per card (enforced by data/dataset.test.ts).
  options: BooleanCardOption[];
}

// Open-answer, self-judged card (see AnswerCardOption).
export interface AnswerCard extends CardBase {
  type: "answer";
  options: AnswerCardOption[];
}

// Closed-label card: the question names 2-4 buckets and every option belongs
// to one of them. The player taps an option, then picks a label; the game
// validates the pick itself (no table verdict).
export interface ChoiceCard extends CardBase {
  type: "choice";
  // 2-4 labels, stated verbatim in the question.
  labels: string[];
  options: ChoiceCardOption[];
}

export type Card = BooleanCard | AnswerCard | ChoiceCard;

export interface Dataset {
  cards: Card[];
}

export const OPTIONS_PER_CARD = 10;

// True when tapping an option settles it immediately. Every other card type
// only *reveals* on the tap and scores on a follow-up action (the table's
// verdict, the player's label pick), so new deferred types need no change here.
export function scoresOnTap(card: Card): card is BooleanCard {
  return card.type === undefined || card.type === "boolean";
}

// What a revealed peg shows and how it is coloured, without the caller needing
// to know the card type. `value` is the hidden half (the answer, the label), or
// null when the option is self-evident. `outcome` is null while a deferred
// option is still waiting on its verdict.
export function optionReveal(
  option: CardOption,
  verdict: boolean | undefined,
): { value: string | null; outcome: boolean | null } {
  if ("correct" in option) return { value: null, outcome: option.correct };
  return {
    value: "answer" in option ? option.answer : option.label,
    outcome: verdict ?? null,
  };
}

// Narrows a card to the self-judged "answer" variant. New card types should
// each get a helper like this so call sites stay readable.
export function isAnswerCard(card: Card): card is AnswerCard {
  return card.type === "answer";
}

// Narrows a card to the closed-label "choice" variant.
export function isChoiceCard(card: Card): card is ChoiceCard {
  return card.type === "choice";
}

// Narrows an option to the self-judged "answer" variant (carries `answer`
// instead of `correct`). Companion to isAnswerCard for the option layer.
export function isAnswerCardOption(option: CardOption): option is AnswerCardOption {
  return "answer" in option;
}

// Narrows an option to the closed-label "choice" variant (carries `label`).
export function isChoiceCardOption(option: CardOption): option is ChoiceCardOption {
  return "label" in option;
}
