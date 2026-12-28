# Smart10: overhaul plan

Audit of the `online-db` working tree, including uncommitted changes, on 2026-12-27.

How findings were checked:

- **[R]** reproduced in a running copy (local Firebase emulators, 375×812 phone viewport).
- **[C]** found by reading the code, not reproduced.

Sizes are relative: S, M, L.

## The short version

The theme, the pure reducer and the card format are good. Keep them. The problems are in four places:

1. **Turns can be corrupted.** The UI keeps its own timers and flags beside the reducer, and they disagree.
2. **Phones cut off the answers.** About a quarter of all options do not fit.
3. **One refresh ends the game.** Locally it is lost. Online it freezes for everyone.
4. **Too much waiting, too little drama.** About 2 seconds of overlay per tap, while the decisive last tap has no reveal.

All 622 tests pass with these bugs present. 45 test definitions cover game logic; most of the rest check card data. No test covers a screen or online play.

## Phase 0: Safety net (S) — done

| Problem | Where | Fix |
| --- | --- | --- |
| 22 changed files and 4 untracked paths are uncommitted, including the choice-card feature | working tree | Commit in logical pieces before anything else |
| `examples/` holds 934 MB of photos and is not ignored, so `git add .` would commit it | `.gitignore` | Ignore it |
| `npm run dev` uses the **production** Firebase | `src/firebase/config.ts` | Use emulators in dev by default, production only by explicit env flag |
| Lint fails with 28 errors | several | Fix, then run lint, test and build in CI |
| No error boundary: any render error blanks the app [R] | `src/main.tsx` | Add one with a "Volver al inicio" button |

## Phase 1: Fair turns (M) — done

### One root cause, several bugs

After a tap the reducer moves to the next player at once, while the screen spends about 2 seconds showing the previous player's result. During the first 650 ms the board is live for the wrong player.

**Fix:** make the result part of the game state.

- Add a `resolving` phase and `lastTurn: { playerIndex, optionIndex, outcome, cause }`.
- A new `CONTINUE` action moves to the next turn or to round end.
- Every play action carries its `playerIndex`; the reducer rejects stale ones.
- Remove `justRevealedIndex`, `tapOccurredRef`, `lastResult` and `handoffPlayer` from `game.tsx`.

| Bug this fixes | Check |
| --- | --- |
| A quick second tap plays for the next player. In the test, Jugador 2 was eliminated without having a turn. | [R] |
| The last tap of a round jumps straight to "Fin de la ronda", with no reveal | [R] |
| Solo Blitz: the clock freezes after the first tap | [R] |
| The same freeze when only one player is still active | [C] |
| Online, the other players never see or hear whether an answer was right | [C] |

### Separate bugs

| Problem | Check | Fix |
| --- | --- | --- |
| **Choice cards print the answer on the dial while asking for it** ("Kraken · Fantástico") | [R] | Show `value` and `info` only once there is an outcome (`option_peg.tsx`, `optionReveal`) |
| Blitz: opening and cancelling "¡Me planto!" refills the clock (9 s back to 15 s) | [R] | Pause without resetting |
| Blitz: on choice and answer cards the clock stops at the tap, so thinking time is unlimited | [C] | Keep one deadline per turn, including the pick |
| Blitz: in dev, one timeout eliminates two players (not in the production build) | [R] | Dispatch from the effect, not inside a state updater |
| A score above the target disappears from the track | [C] | Clamp to the last slot |
| Removing then adding a player can duplicate an avatar | [C] | Pick the first free one |

**Done when:** each row has a regression test, and a component test proves a double tap plays only once.

## Phase 2: Readable on a phone (M) — done

| Problem | Check | Fix |
| --- | --- | --- |
| About 26% of options are cut off at 375 px, affecting 53 of 89 cards. On the vikings card, 8 of 10. | [R] vikings card; totals estimated from text width | Drop the oval offset and shrink the number on phones; let options grow to 3 or 4 lines; use one column for long-text cards |
| "Turno de Juga…": the player's name is cut off | [R] | Show avatar and name only; move the card number elsewhere |
| "Siguiente carta" sits at 1229 px on an 812 px screen | [R] | Sticky button; scores first, answers second, voting as two small icons |
| Low contrast: result text 2.0 to 2.6:1, brass text on cream 2.4:1 (4.5:1 is the usual minimum) | computed | Lighter green and red on felt, darker brass on cream |
| Dialogs do not trap focus or close with Escape | [C] | Use native `<dialog>` |

**Done when:** an automated check renders every card at 360 px and finds no clipped option.

## Phase 3: Never lose a game (M) — done

- **Save and resume [R].** A reload currently loses everything. Save the state locally and offer "Continuar partida".
- **In-game menu.** There is no way to quit, restart or read the rules during play. Add all three.
- **How to play.** The app never explains the rules. Add three short screens on first launch.
- **Remember the table.** Keep names, avatars and settings between games.
- **Announce the ending.** Once someone reaches the target the button still says "Siguiente carta", and ties go to an extra card unannounced. Use "Ver ganador" and "¡Desempate!".

## Phase 4: More fun (L) — done, except item 7

In order of value:

1. **Cut the waiting.** Nothing on the card is secret, so the full-screen "Ahora juega" overlay is not needed. Show the result on the option and slide in the next player, in about 0.8 s instead of about 2 s.
2. **Add drama to the risk.** Show the points at stake on the button ("Me planto con 4"), raise the sound with each point, and make losing a big pot hurt.
3. **Say it before you see it.** 61 of 89 cards are open-answer, and tapping one shows the answer immediately. Add a step: tap, say it aloud, then "Mostrar respuesta".
4. **Give solo mode stakes.** You cannot lose today; you play until you reach the target. Make it a 10-card run with a personal best, then a daily card with a shareable result.
5. **Avoid repeats.** Remember seen cards across games and deal unseen ones first.
6. **Better endings.** Show the turning point: biggest pot lost, best round, comeback.
7. **Later:** teams, category choice, difficulty.

## Phase 5: Online that survives real phones (L) — done, except judging open answers (decision 1)

| Problem | Check | Fix |
| --- | --- | --- |
| **If the current player refreshes, the game freezes for everyone.** They cannot rejoin and nobody can skip them. | [R] | Remember the room, allow rejoin by `uid`, add a skip button (the text already exists, unused) |
| After a connection drop a player stays marked disconnected | [C] | Watch `.info/connected` and set presence again |
| If the host disappears, nobody can deal the next card | [C] | Move the host role automatically |
| Two people joining at once can overwrite each other in `order` | [C] | Join in a transaction |
| Leaving and then closing the tab can recreate a ghost player or room | [C] | Cancel `onDisconnect` when leaving |
| Everyone joins as 🦊 | [R] | Assign a free avatar |
| Players judge their own open answers and the others get no say | [C] | See decision 1 |
| Sharing sends no room link | [C] | `?sala=CODE` opens the join screen |
| Any signed-in user can write to any room whose code they know | [C] | Limit writes to room members |

A future "leave game" button must not remove the player from `order`: turns are matched by position.

**Done when:** a two-browser emulator test covers refresh, disconnect, host loss and simultaneous joins.

## Phase 6: Content and housekeeping (M)

**Security** — done

- Any anonymous user can rewrite any card for all players. In the emulator, one bad edit made the app go blank for anyone dealt that card, and it is cached on their device [R]. The rules comment calls this open access intentional, but the effect is worse than it suggests. Restrict edits to your account and validate cards before using them.
- Vote counts can be set to any number [R].

**Seeding**

- The seed button reports success even when every write is denied [R].
- If writes were allowed, re-seeding would reset votes and re-enable disabled cards [C].
- Replace it with an admin script.

**Cards**

- Only 89 cards, 20 of them Argentine. Aim for at least 200.
- The original deck uses Spain's Spanish and references ("Albaricoque", names in Spain in 2020). Adapt it.
- Fact-check everything. For example, "Presidentes entre el 20 y el 31 de diciembre de 2001 = 5" looks wrong: the usual count of five includes Duhalde, who took office on 2 January 2002.

**Code**

- Firebase is in the main bundle (1.19 MB, 312 kB gzipped), so offline players download it too. Load it on demand.
- Type the room state, share one `startGame` between lobby and rematch, and delete unused deck voting.
- Update the README: it says there is no backend and omits choice cards.

## Decisions for Martin

1. **Open answers in solo and online.** Recommended: offer four choices taken from the other answers on the same card. It is fair, needs no new content and works with Blitz. The alternative is letting the other players judge.
2. **Card editing.** Recommended: only your account.
3. **The original deck.** Its 69 cards are transcribed from the retail game, and the app uses its name. That is a copyright and trademark risk if it is public. Recommended: keep it private and publish with your own cards and name.

## Suggested order

Phases 0 to 3 first, in order: they make pass-and-play correct, readable and safe. Then Phase 4, starting with items 1 to 3. Do the Phase 6 security fix before sharing the app more widely. Phase 5 depends on the Phase 1 state change, so do not start it earlier.
