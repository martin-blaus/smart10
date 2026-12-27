import { describe, it, expect } from "vitest";
import { buildDeck } from "./deck";
import { ALL_CARDS, DATASETS } from "../../data";

describe("buildDeck", () => {
  it("builds a deck for a specific dataset key", () => {
    const deck = buildDeck("argentina");
    expect(deck).toHaveLength(DATASETS.argentina.length);
  });

  it("builds a deck with all datasets mixed when 'all' is chosen", () => {
    const deck = buildDeck("all");
    expect(deck).toHaveLength(ALL_CARDS.length);

    // Verify it contains card IDs from all datasets
    const allIds = ALL_CARDS.map((c) => c.id);
    expect(new Set(deck)).toEqual(new Set(allIds));
  });

  it("deals unseen cards first, then the ones seen longest ago", () => {
    const all = DATASETS.argentina.map((c) => c.id);
    const seen = all.slice(0, 15);
    const deck = buildDeck("argentina", undefined, seen);
    const unseen = all.length - seen.length;
    expect(new Set(deck.slice(0, unseen))).toEqual(new Set(all.slice(15)));
    expect(new Set(deck.slice(unseen, unseen + 10))).toEqual(new Set(seen.slice(0, 10)));
  });
});
