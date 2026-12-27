// Game state and actions. The reducer in game/logic.ts is pure: no randomness
// or clock reads happen inside it — shuffled decks are passed in via actions.

export type RoundStatus = "active" | "passed" | "failed";

// Game-long counters used for the end-of-game awards and stat lines. Never
// reset between rounds (only at START_GAME) — currentStreak is the one
// exception that's mutated outside of resets, broken by a wrong answer or a
// timeout, but NOT by planting or a new round.
export interface PlayerStats {
  correct: number;
  wrong: number;
  timeouts: number;
  planted: number;
  bestStreak: number;
  currentStreak: number;
  bestRound: number; // most points ever banked in a single round
  biggestLoss: number; // most points ever lost to one miss
}

export interface Player {
  name: string;
  token: string; // emoji
  score: number; // banked, permanent
  pendingPoints: number; // at risk during the current round
  roundStatus: RoundStatus;
  stats: PlayerStats;
}

// "resolving" sits between an action and its consequence for the turn order: the
// outcome is scored and on show, but nobody can act until CONTINUE.
export type Phase = "setup" | "playing" | "resolving" | "roundEnd" | "gameOver";

export type TurnOutcome = "correct" | "wrong" | "timeout" | "planted";

export interface TurnResult {
  playerIndex: number;
  optionIndex: number | null; // null when no option was in play
  outcome: TurnOutcome;
  // The pot after a correct answer, what was banked by planting, or what a miss lost.
  points: number;
}

export interface GameState {
  phase: Phase;
  players: Player[];
  currentPlayerIndex: number;
  roundStartPlayerIndex: number;
  deck: string[]; // remaining card ids, shuffled
  usedCardIds: string[]; // cards already played this game
  currentCardId: string | null;
  revealedOptions: number[]; // option indexes revealed on the current card
  // Option that is revealed but not yet settled — waiting on the table's
  // verdict (answer cards) or the player's label pick (choice cards). Null when
  // nothing is pending. Which action resolves it follows from the card's type.
  pendingOptionIndex: number | null;
  // Answer cards only: the pending option's answer is out and being judged.
  // Until then the player is still thinking, so it stays hidden everywhere.
  answerShown: boolean;
  // Verdicts delivered on answer- and choice-card options this card (index →
  // judged correct). Used for rendering the peg green/red; cleared each card.
  optionVerdicts: Record<number, boolean>;
  targetScore: number;
  // A solo run ends after this many cards, whatever the score. Null when the
  // game is a race to targetScore.
  cardLimit: number | null;
  history: number[][]; // everyone's score after each finished card
  // Identifies the current turn; bumps whenever a new one begins. Turn actions
  // carry it so a late or duplicate one can't land on somebody else's turn.
  turn: number;
  // How the latest turn on this card went; null until the first one resolves.
  lastTurn: TurnResult | null;
  winnerIndexes: number[]; // filled when phase === "gameOver"
  blitz: boolean;
}

export type Action =
  | {
      type: "START_GAME";
      players: { name: string; token: string }[];
      targetScore: number;
      deck: string[];
      blitz: boolean;
      cardLimit?: number | null;
    }
  | { type: "TAP_OPTION"; turn: number; optionIndex: number }
  | { type: "SHOW_ANSWER"; turn: number }
  | { type: "JUDGE_ANSWER"; turn: number; correct: boolean }
  | { type: "CHOOSE_LABEL"; turn: number; label: string }
  | { type: "PASS"; turn: number }
  | { type: "TIME_OUT"; turn: number }
  | { type: "FORFEIT"; turn: number } // the player left with an option pending
  | { type: "CONTINUE"; turn: number }
  | { type: "NEXT_ROUND" }
  | { type: "RESUME"; state: GameState } // pick up a saved local game
  | { type: "RESTART" };
