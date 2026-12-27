import { expect, it } from "vitest";
import { ALL_CARDS, isAnswerCard } from "../../data";
import { dailyCardId, dayKey } from "./daily";

const day = (i: number) => dayKey(new Date(2026, 11, 27 + i));
const eligible = ALL_CARDS.filter((c) => !isAnswerCard(c)).map((c) => c.id);

it("deals every auto-checked card once before repeating", () => {
  const cycle = eligible.map((_, i) => dailyCardId(day(i)));
  expect(new Set(cycle)).toEqual(new Set(eligible));
  expect(dailyCardId(day(eligible.length))).toBe(cycle[0]);
});

it("uses the local calendar day", () => {
  expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
});
