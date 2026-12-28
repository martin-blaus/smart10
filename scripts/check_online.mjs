/* global console, process, localStorage, fetch, setTimeout, URL */
// Plays online games in several browsers against the local emulators and breaks
// them on purpose: refreshes, lost connections, a vanished host, simultaneous
// joins. Run with `npm run test:online`, which starts the emulators. An argument
// runs only the scenarios whose name contains it.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const DB = "http://localhost:9000";
const NS = "ns=smart10-cb385-default-rtdb";
const WAIT = { timeout: 20_000 };

const server = await createServer({ server: { port: 0 }, logLevel: "error" });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: "chrome" });

const room = async (code) =>
  (
    await fetch(`${DB}/rooms/${code}.json?${NS}`, {
      headers: { Authorization: "Bearer owner" },
    })
  ).json();
async function until(what, check) {
  const end = Date.now() + WAIT.timeout;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  assert.fail(`timed out: ${what}`);
}

// A phone: its own storage and identity, and a connection that can be cut.
async function phone() {
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
  });
  await context.addInitScript(() =>
    localStorage.setItem("smart10:how-to-seen", "true"),
  );
  const net = { down: false, sockets: new Set() };
  await context.routeWebSocket(/:9000/, (ws) => {
    if (net.down) return void ws.close();
    ws.connectToServer();
    net.sockets.add(ws);
  });
  await context.route(/:9000/, (route) =>
    net.down ? route.abort() : route.continue(),
  );
  const self = {
    page: null,
    async open(query = "") {
      self.page = await context.newPage();
      self.page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
      await self.page.goto(base + query);
    },
    cut() {
      net.down = true;
      for (const ws of net.sockets) ws.close();
      net.sockets.clear();
    },
    restore: () => void (net.down = false),
    button: (name) => self.page.getByRole("button", { name }),
    sees: (text) =>
      self.page
        .getByText(text)
        .first()
        .waitFor({ ...WAIT, state: "attached" }),
    async create(name) {
      await self.open();
      await self.button("En línea").click();
      await self.page.locator("input").first().fill(name);
      await self.page.locator("button.btn-brass.w-full").click();
      await self.sees("Sala de espera");
      return self.page.locator("span.font-mono").innerText();
    },
    async join(code, name) {
      await self.open(`?sala=${code}`);
      await self.page.locator("input").first().fill(name);
      await self.page.locator("button.btn-brass.w-full").click();
      await self.sees("Sala de espera");
    },
    async plant() {
      await self.page.locator("#pass-btn:enabled").click(WAIT);
      await self.button("Sí, me planto").click();
    },
    nextCard: () => self.page.locator("#next-round-btn").click(WAIT),
    async leave() {
      await self.page.locator("#menu-btn").click();
      await self.button("Salir").click();
      await self.button("Sí, salir").click();
      await self.page.locator("#daily-btn").waitFor(WAIT);
    },
  };
  return self;
}

async function table() {
  const [ana, beto] = [await phone(), await phone()];
  const code = await ana.create("Ana");
  await beto.join(code, "Beto");
  await ana.button("Empezar partida").click(WAIT);
  await beto.sees("Turno de Ana");
  return { ana, beto, code };
}

const scenarios = {
  async "a refresh on your turn brings you back to it"() {
    const { ana, beto } = await table();
    await ana.page.reload();
    await ana.plant();
    await beto.plant();
    await ana.page.locator("#next-round-btn").waitFor(WAIT);
  },

  async "a player who vanishes can be skipped, and gets the seat back"() {
    const { ana, beto } = await table();
    await ana.plant();
    await beto.sees("Turno de Beto");
    await beto.page.close();
    await ana.sees("Beto se desconectó.");
    await ana.page.locator("#skip-btn").click(WAIT);
    await ana.nextCard(); // Beto starts this one: passed over without waiting
    await ana.plant();
    await ana.page.locator("#next-round-btn").waitFor(WAIT);
    await beto.open();
    await beto.sees("Fin de la ronda");
    await ana.nextCard();
    await ana.plant();
    await beto.plant();
  },

  async "another player takes over from a vanished host"() {
    const { ana, beto, code } = await table();
    await ana.plant();
    await beto.sees("Turno de Beto");
    await ana.page.close();
    await beto.plant();
    await beto.nextCard();
    await beto.plant();
    await beto.page.locator("#skip-btn").click(WAIT);
    await beto.nextCard();
    await ana.open();
    await ana.sees("Turno de");
    const { hostUid, order } = await room(code);
    assert.equal(hostUid, order[1]);
  },

  async "a dropped connection recovers by itself"() {
    const { ana, beto, code } = await table();
    const connected = async () => {
      const r = await room(code);
      return r.players[r.order[1]].connected;
    };
    beto.cut();
    await beto.sees("Sin conexión");
    await until(
      "Beto is marked as disconnected",
      async () => !(await connected()),
    );
    beto.restore();
    await until("Beto is marked as connected", connected);
    await ana.plant();
    await beto.plant();
  },

  async "people joining at once all get a seat and their own avatar"() {
    const ana = await phone();
    const code = await ana.create("Ana");
    const guests = await Promise.all(Array.from({ length: 6 }, phone));
    await Promise.all(guests.map((g, i) => g.join(code, `G${i}`)));
    const { order, players } = await room(code);
    assert.equal(new Set(order).size, 7);
    assert.deepEqual(new Set(order), new Set(Object.keys(players)));
    assert.equal(new Set(Object.values(players).map((p) => p.token)).size, 7);
  },

  async "leaving is final: no ghosts, and the code still lets you back in"() {
    const { ana, beto, code } = await table();
    await beto.leave();
    await beto.page.close();
    await ana.plant();
    await ana.nextCard();
    await ana.plant();
    await beto.open(`?sala=${code}`);
    await beto.page.locator("button.btn-brass.w-full").click();
    await beto.sees("Fin de la ronda");
    await beto.leave();
    await ana.leave();
    await ana.page.close();
    await beto.page.close();
    await new Promise((r) => setTimeout(r, 1000));
    assert.equal(await room(code), null);
  },

  async "removing someone from the lobby tells them, and they stay out"() {
    const [ana, beto] = [await phone(), await phone()];
    const code = await ana.create("Ana");
    await beto.join(code, "Beto");
    await ana.button("Expulsar jugador").click(WAIT);
    await beto.sees("No estás en la sala");
    await beto.page.close();
    await new Promise((r) => setTimeout(r, 1000));
    assert.equal(Object.keys((await room(code)).players).length, 1);
  },

  async "outsiders can't write to a room"() {
    const { ana, code } = await table();
    const lobby = await (await phone()).create("Zoe");
    const signUp = await fetch(
      "http://localhost:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      },
    );
    const { idToken, localId } = await signUp.json();
    const call = async (method, path, body) => {
      const url = new URL(`${DB}/${path}.json?${NS}&auth=${idToken}`);
      return (await fetch(url, { method, body: body && JSON.stringify(body) }))
        .status;
    };
    const seat = { name: "X", token: "🦊", connected: true };
    assert.equal(await call("GET", "rooms"), 401, "list rooms");
    assert.equal(
      await call("PUT", `rooms/${code}/game/version`, 99),
      401,
      "touch a game",
    );
    assert.equal(
      await call("PUT", `rooms/${code}/players/${localId}`, seat),
      401,
      "join mid-game",
    );
    assert.equal(await call("DELETE", `rooms/${code}`), 401, "delete a room");
    assert.equal(
      await call("PUT", `rooms/${lobby}/hostUid`, localId),
      401,
      "take over a lobby",
    );
    assert.equal(
      await call("PUT", `rooms/${lobby}/players/${localId}`, seat),
      200,
      "join a lobby",
    );
    await ana.plant(); // and the game they tried to touch goes on
  },
};

// Every scenario has its own room and browsers, so they run side by side.
const started = Date.now();
const results = await Promise.all(
  Object.entries(scenarios)
    .filter(([name]) => name.includes(process.argv[2] ?? ""))
    .map(async ([name, run]) => {
      try {
        await run();
        console.log(`ok    ${name}`);
        return true;
      } catch (e) {
        console.log(
          `FAIL  ${name}\n      ${String(e.stack ?? e)
            .split("\n")
            .slice(0, 6)
            .join("\n      ")}`,
        );
        return false;
      }
    }),
);
console.log(
  `${results.filter(Boolean).length}/${results.length} in ${Math.round((Date.now() - started) / 1000)}s`,
);
await browser.close();
await server.close();
process.exit(results.every(Boolean) ? 0 : 1);
