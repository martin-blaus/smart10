import { afterEach, describe, it, expect } from "vitest";
import { setOverlay } from "./card_store";
import { buildDeck, getCard } from "./deck";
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

describe("edited cards", () => {
  const base = getCard("orig-001")!;
  const edit = (entry: object) => {
    setOverlay(new Map([[base.id, entry]]));
    return getCard(base.id);
  };
  afterEach(() => setOverlay(new Map()));

  it("uses a well-formed edit", () => {
    expect(edit({ question: "¿Otra?" })?.question).toBe("¿Otra?");
  });

  it.each([
    ["an empty question", { question: " " }],
    ["a question that isn't text", { question: 5 }],
    ["no options", { options: [] }],
    ["too few options", { options: base.options.slice(1) }],
    ["empty options", { options: base.options.map(() => null) }],
    ["options without a text", { options: base.options.map((o) => ({ ...o, text: "" })) }],
    ["options of no known type", { options: base.options.map((o) => ({ text: o.text })) }],
    ["an info that isn't text", { options: base.options.map((o) => ({ ...o, info: {} })) }],
  ])("falls back to the original card on %s", (_, entry) => {
    expect(edit(entry)).toBe(base);
  });
});
