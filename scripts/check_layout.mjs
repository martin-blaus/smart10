/* global console, process, document, window, getComputedStyle, NodeFilter */
// Renders every card in Chrome at phone widths and fails if any text is
// clipped or spills out of its peg or the dial. Unit tests can't see this:
// jsdom has no layout engine.
import { chromium } from "playwright-core";
import { createServer } from "vite";

const WIDTHS = [320, 360, 390];

function findProblems() {
  const problems = [];
  const EPS = 1;
  for (const host of document.querySelectorAll("[data-card]")) {
    const id = `${host.dataset.card}${host.dataset.revealed === "true" ? " (revealed)" : ""}`;
    const dial = host.querySelector(".dial");
    for (const el of dial.querySelectorAll("*")) {
      if (getComputedStyle(el).overflow === "visible") continue;
      if (el.scrollHeight > el.clientHeight + EPS || el.scrollWidth > el.clientWidth + EPS) {
        problems.push(`${id}: clipped "${el.textContent.trim()}"`);
      }
    }
    const walker = document.createTreeWalker(dial, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const box = (node.parentElement.closest("[data-peg]") ?? dial).getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(node);
      const outside = [...range.getClientRects()].some(
        (r) => r.left < box.left - EPS || r.right > box.right + EPS || r.bottom > box.bottom + EPS,
      );
      if (outside) problems.push(`${id}: spills out "${node.textContent.trim()}"`);
    }
    const edge = dial.getBoundingClientRect();
    for (const peg of dial.querySelectorAll("[data-peg]")) {
      const r = peg.getBoundingClientRect();
      if (r.left < edge.left - EPS || r.right > edge.right + EPS) problems.push(`${id}: peg leaves the dial`);
    }
  }
  if (document.documentElement.scrollWidth > window.innerWidth) problems.push("page scrolls sideways");
  return { problems, cards: document.querySelectorAll("[data-card]").length };
}

const server = await createServer({ server: { port: 0 }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({ channel: "chrome" });
let failed = false;
try {
  const page = await browser.newPage();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${server.resolvedUrls.local[0]}tests/layout/index.html`);
  await page.waitForSelector("[data-card]");
  await page.evaluate(() => document.fonts.ready);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    const { problems, cards } = await page.evaluate(findProblems);
    console.log(`${width}px: ${cards} renders, ${problems.length} problems`);
    problems.slice(0, 15).forEach((p) => console.log(`  ${p}`));
    failed ||= problems.length > 0 || cards === 0;
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
