import { describe, it, expect } from "vitest";
import { DATASETS } from "./index";
import { OPTIONS_PER_CARD } from "./types";
import type { Card } from "./types";

// The one field each card type's options must carry — and, by omission, the
// ones they must not. Adding a type means one entry here, not an extra negative
// assertion in every existing branch.
const DISCRIMINATOR: Record<string, string> = {
  boolean: "correct",
  answer: "answer",
  choice: "label",
};

describe("dataset integrity", () => {
  function runIntegrityTests(name: string, cards: Card[]) {
    describe(name, () => {
      it("has at least one card", () => {
        expect(cards.length).toBeGreaterThan(0);
      });

      it("has unique card ids", () => {
        const ids = cards.map((c) => c.id);
        expect(new Set(ids).size).toBe(ids.length);
      });

      for (const card of cards) {
        describe(`card ${card.id}`, () => {
          it("has a non-empty category and question", () => {
            expect(card.category.trim()).not.toBe("");
            expect(card.question.trim()).not.toBe("");
          });

          it("has a known type", () => {
            expect([undefined, "boolean", "answer", "choice"]).toContain(card.type);
          });

          it(`has exactly ${OPTIONS_PER_CARD} options`, () => {
            expect(card.options).toHaveLength(OPTIONS_PER_CARD);
          });

          it("options carry exactly their own type's field", () => {
            const own = DISCRIMINATOR[card.type ?? "boolean"];
            const foreign = Object.values(DISCRIMINATOR).filter((f) => f !== own);
            for (const o of card.options) {
              expect(own in o).toBe(true);
              for (const f of foreign) expect(f in o).toBe(false);
            }
          });

          it("has non-empty, unique option texts", () => {
            const texts = card.options.map((o) => o.text.trim());
            expect(texts.every((t) => t !== "")).toBe(true);
            expect(new Set(texts).size).toBe(texts.length);
          });

          if (card.type === "choice") {
            it("declares 2-4 unique, non-empty labels", () => {
              expect(card.labels.length).toBeGreaterThanOrEqual(2);
              expect(card.labels.length).toBeLessThanOrEqual(4);
              expect(card.labels.every((l) => l.trim() !== "")).toBe(true);
              expect(new Set(card.labels).size).toBe(card.labels.length);
            });

            it("options carry a declared label", () => {
              for (const o of card.options) expect(card.labels).toContain(o.label);
            });

            it("uses at least two of its labels", () => {
              const used = new Set(card.options.map((o) => o.label));
              expect(used.size).toBeGreaterThanOrEqual(2);
            });
          } else if (card.type === "answer") {
            it("answer options carry a non-empty answer", () => {
              for (const o of card.options) {
                expect(typeof o.answer).toBe("string");
                expect(o.answer.trim()).not.toBe("");
              }
            });
          } else {
            it("boolean options carry a boolean correct flag", () => {
              for (const o of card.options) expect(typeof o.correct).toBe("boolean");
            });

            it("has at least one correct and one incorrect option", () => {
              expect(card.options.some((o) => o.correct)).toBe(true);
              expect(card.options.some((o) => !o.correct)).toBe(true);
            });
          }
        });
      }
    });
  }

  // Every registered dataset is validated automatically.
  for (const [key, cards] of Object.entries(DATASETS)) {
    runIntegrityTests(key, cards);
  }
});
