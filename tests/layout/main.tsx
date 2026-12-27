// Every shipped card, before and after its answers are revealed, in the same
// page gutter the game screen uses. Measured by scripts/check_layout.mjs.
import { createRoot } from "react-dom/client";
import "@fontsource/fraunces/600.css";
import "@fontsource/nunito-sans/400.css";
import "@fontsource/nunito-sans/600.css";
import "@fontsource/nunito-sans/700.css";
import "../../src/index.css";
import { ALL_CARDS } from "../../data";
import { RoundCard } from "../../src/components/round_card";

createRoot(document.getElementById("root")!).render(
  <div className="px-3 sm:px-4">
    {ALL_CARDS.flatMap((card) =>
      [false, true].map((revealAll) => (
        <div key={`${card.id}-${revealAll}`} data-card={card.id} data-revealed={revealAll}>
          <RoundCard card={card} revealed={[]} revealAll={revealAll} />
        </div>
      )),
    )}
  </div>,
);
