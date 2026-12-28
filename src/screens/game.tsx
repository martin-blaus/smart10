import { useEffect, useRef, useState } from "react";
import type { Action, GameState } from "../types";
import { getCard } from "../game/deck";
import { finishersOf } from "../game/logic";
import { markCardSeen } from "../game/seen_cards";
import {
  isAnswerCardOption,
  isChoiceCard,
  isChoiceCardOption,
  isAnswerCard,
} from "../../data";
import { strings } from "../i18n/strings";
import { RoundCard } from "../components/round_card";
import { TurnBanner } from "../components/turn_banner";
import { Scoreboard } from "../components/scoreboard";
import { JudgePanel } from "../components/judge_panel";
import { SayPanel } from "../components/say_panel";
import { ChoicePanel } from "../components/choice_panel";
import { ConfirmDialog } from "../components/confirm_dialog";
import { sounds } from "../sounds";
import { GameMenu } from "../components/game_menu";
import { useWakeLock } from "../hooks/useWakeLock";
import { BIG_POT, useTurnFlow } from "../hooks/useTurnFlow";
import { BLITZ_SECONDS, useBlitzClock } from "../hooks/useBlitzClock";
import { CardVoting } from "../components/card_voting";

interface Props {
  state: GameState;
  dispatch: (action: Action) => void;
  userId?: string | null;
  // Online play: when `online` is true, only the active player may interact and
  // only the host may advance rounds. Both default to permissive so the
  // pass-and-play (single-device) flow is unaffected.
  online?: boolean;
  isMyTurn?: boolean;
  isHost?: boolean;
  onRestart?: () => void; // deal again with the same table; local games only
  onQuit: () => void;
  quitWarning?: string; // asked before quitting; local games are saved instead
  turnDropped?: boolean; // online: whoever's turn it is lost their connection
  onSkipTurn?: () => void; // online: present once they've been gone long enough
  bestScore?: number | null; // solo runs: the score to beat
}

const DOT_STAGGER_MS = 60;

export function GameScreen({
  state,
  dispatch,
  userId = null,
  online = false,
  isMyTurn = true,
  isHost = true,
  onRestart,
  onQuit,
  quitWarning,
  turnDropped = false,
  onSkipTurn,
  bestScore = null,
}: Props) {
  // In pass-and-play everyone shares the device, so anyone can act. Online,
  // input is restricted to the client whose turn it is.
  const canInteract = !online || isMyTurn;
  useWakeLock(state.phase !== "gameOver");
  const card = getCard(state.currentCardId);
  const [confirmingPass, setConfirmingPass] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const bankTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const judged = card !== null && isAnswerCard(card);
  const { landed, guarding } = useTurnFlow(state, dispatch, {
    acting: canInteract,
    outcomeKnown: judged,
  });

  // Flying score dots state
  interface FlyingDot {
    id: number;
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    delay: number;
  }
  const [flyingDots, setFlyingDots] = useState<FlyingDot[]>([]);

  const animateFlyingDots = (
    srcId: string,
    destId: string,
    count: number,
  ) => {
    const srcEl = document.getElementById(srcId);
    const destEl = document.getElementById(destId);
    if (!srcEl || !destEl || count <= 0) return;

    const srcRect = srcEl.getBoundingClientRect();
    const destRect = destEl.getBoundingClientRect();

    const startX = srcRect.left + srcRect.width / 2;
    const startY = srcRect.top + srcRect.height / 2;
    const endX = destRect.left + destRect.width / 2;
    const endY = destRect.top + destRect.height / 2;

    const newDots = Array.from({ length: count }).map((_, i) => ({
      id: Math.random() + i,
      startX,
      startY,
      endX,
      endY,
      delay: i * DOT_STAGGER_MS,
    }));

    setFlyingDots((prev) => [...prev, ...newDots]);
  };

  useEffect(() => {
    return () => {
      if (bankTimeoutRef.current) clearTimeout(bankTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (state.phase === "roundEnd") {
      sounds.roundEnd();
    }
  }, [state.phase]);

  const { currentCardId } = state;
  useEffect(() => {
    if (currentCardId) markCardSeen(currentCardId);
  }, [currentCardId]);

  // The clock covers all of the player's thinking: choosing an option, then the
  // label or saying the answer. It stops once an answer is out to be judged.
  const timeLeft = useBlitzClock(
    state.turn,
    state.blitz &&
      state.phase === "playing" &&
      canInteract &&
      !confirmingPass &&
      // Online the others are waiting, so the menu is no way to buy time.
      !(menuOpen && !online) &&
      !state.answerShown,
    () => dispatch({ type: "TIME_OUT", turn: state.turn }),
  );

  if (!card) return null;

  const current = state.players[state.currentPlayerIndex];

  // The revealed-but-unsettled option, if any. Which panel it opens follows
  // from its own shape: an answer awaits the table, a label awaits the player.
  const pendingOption =
    state.pendingOptionIndex !== null ? card.options[state.pendingOptionIndex] : null;
  const judgingAnswerOption =
    pendingOption && isAnswerCardOption(pendingOption) ? pendingOption : null;
  const choosingChoiceOption =
    pendingOption && isChoiceCardOption(pendingOption) ? pendingOption : null;

  // What is at risk. While a peg is still turning it must not give away how the
  // turn went, so it reads as it did before.
  const { lastTurn } = state;
  const inSuspense = state.phase === "resolving" && landed === null && lastTurn !== null;
  const pot = inSuspense
    ? lastTurn.points - (lastTurn.outcome === "correct" ? 1 : 0)
    : current.pendingPoints;
  const potLost =
    landed !== null &&
    (landed.outcome === "wrong" || landed.outcome === "timeout") &&
    landed.points >= BIG_POT;

  // Between turns nobody can act.
  const locked =
    state.phase !== "playing" ||
    guarding ||
    state.pendingOptionIndex !== null ||
    !canInteract;

  const handleTap = (optionIndex: number) => {
    if (locked) return;
    sounds.tap();
    dispatch({ type: "TAP_OPTION", turn: state.turn, optionIndex });
  };

  const doPass = () => {
    dispatch({ type: "PASS", turn: state.turn });
  };

  const handlePass = () => {
    if (locked) return;

    if (current.pendingPoints === 0) {
      setConfirmingPass(true);
      return;
    }

    // The points fly while the turn moves on; nobody waits for them.
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      sounds.bankPointFly(current.pendingPoints);
      animateFlyingDots("pass-btn", "scoreboard-panel", current.pendingPoints);
      bankTimeoutRef.current = setTimeout(
        () => setFlyingDots([]),
        current.pendingPoints * DOT_STAGGER_MS + 500,
      );
    }
    doPass();
  };

  const menu = (
    <GameMenu
      open={menuOpen}
      onOpenChange={setMenuOpen}
      onRestart={onRestart}
      onQuit={onQuit}
      quitWarning={quitWarning}
    />
  );

  if (state.phase === "roundEnd") {
    const finishers = finishersOf(state);
    const tied = finishers.length > 1;
    // A passed/banked player keeps their round total in pendingPoints; a failed
    // player has it zeroed. Use it to show what happened this round.
    return (
      <div className="min-h-screen flex flex-col items-center px-3 sm:px-4 pt-6 gap-5 fade-in max-w-md mx-auto relative">
        <div className="absolute top-4 right-4 z-10">
          {menu}
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-parchment mt-1.5">
          {strings.roundEndTitle}
        </h1>
        {tied && (
          <p role="status" className="text-center text-brass-hi font-semibold text-balance">
            {strings.tiebreakNotice(
              new Intl.ListFormat("es").format(finishers.map((i) => state.players[i].name)),
            )}
          </p>
        )}
        <ul className="w-full flex flex-col gap-2">
          {state.players.map((p, i) => {
            const failed = p.roundStatus === "failed";
            return (
              <li
                key={i}
                className="flex items-center justify-between gap-3 panel px-4 py-2.5"
              >
                <span className="text-parchment min-w-0 flex items-center gap-2">
                  <span aria-hidden="true" className="select-none">{p.token}</span>
                  <span className="min-w-0 wrap-anywhere">{p.name}</span>
                </span>
                <span className="flex items-center gap-3 shrink-0">
                  <span
                    id={`player-pending-${i}`}
                    className={
                      "text-sm font-semibold " +
                      (failed ? "text-wrong-hi" : "text-correct-hi")
                    }
                  >
                    {failed
                      ? strings.statusFailed
                      : `${strings.statusPassed} +${p.pendingPoints}`}
                  </span>
                  <span
                    id={`player-score-${i}`}
                    className="font-display font-bold tabular-nums text-parchment text-xl"
                  >
                    {p.score}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>

        <div className="w-full">
          <span className="eyebrow text-parchment-dim block mb-2 text-center">
            {strings.roundEndAnswers}
          </span>
          <RoundCard
            card={card}
            revealed={state.revealedOptions}
            revealAll
            cardNumber={state.usedCardIds.length}
            questionAs="p"
            verdicts={state.optionVerdicts}
          />
        </div>

        {userId && state.currentCardId && (
          <CardVoting cardId={state.currentCardId} userId={userId} />
        )}

        {/* Always in reach: the answers run longer than a phone screen. */}
        <div className="sticky bottom-0 z-20 self-stretch -mx-3 sm:-mx-4 mt-auto pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex justify-center bg-gradient-to-t from-[#122318] via-[#122318]/90 to-transparent">
          {online && !isHost ? (
            <p className="text-sm text-parchment-dim text-center italic animate-pulse py-2">
              {strings.onlineWaitingHostNext}
            </p>
          ) : (
            <button
              id="next-round-btn"
              onClick={() => dispatch({ type: "NEXT_ROUND" })}
              className="btn-brass text-lg px-10"
            >
              {tied
                ? strings.tiebreak
                : finishers.length === 0
                  ? strings.nextCard
                  : state.players.length === 1
                    ? strings.seeResult
                    : strings.seeWinner}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        "min-h-screen px-3 sm:px-4 py-3 sm:py-4 max-w-2xl mx-auto flex flex-col gap-3 " +
        (potLost ? "shake" : "")
      }
    >
      {state.blitz && (
        <div className="w-full flex flex-col gap-1.5 px-1 mb-1">
          <div className="flex justify-between items-center text-xs eyebrow text-parchment-dim">
            <span>Tiempo restante</span>
            <span
              className={
                "font-mono font-bold transition-colors " +
                (timeLeft <= 5 ? "text-wrong-hi animate-pulse text-sm" : "text-brass")
              }
            >
              {timeLeft}s
            </span>
          </div>
          <div className="w-full bg-[#122318] h-2 rounded-full overflow-hidden border border-parchment/10 relative">
            <div
              className={
                "h-full rounded-full transition-all duration-1000 ease-linear " +
                (timeLeft <= 5 ? "bg-wrong animate-pulse" : "bg-brass")
              }
              style={{
                width: `${(timeLeft / BLITZ_SECONDS) * 100}%`,
                transitionProperty: timeLeft === BLITZ_SECONDS ? "none" : "width",
              }}
            />
          </div>
        </div>
      )}

      <div className="flex gap-2 items-center w-full">
        <div className="flex-grow min-w-0">
          <TurnBanner
            player={current}
            pot={landed?.outcome === "planted" ? 0 : pot}
            result={landed}
          />
        </div>
        {menu}
      </div>

      <RoundCard
        card={card}
        revealed={state.revealedOptions}
        cardNumber={state.usedCardIds.length}
        disabled={locked}
        onTap={handleTap}
        justRevealedIndex={
          state.phase === "resolving" && !judged ? state.lastTurn?.optionIndex : null
        }
        pendingIndex={state.answerShown ? null : state.pendingOptionIndex}
        verdicts={state.optionVerdicts}
      />

      {online && !isMyTurn ? (
        <div className="panel text-center py-3 mt-1 rounded-2xl border border-brass/10">
          <p className="text-sm text-parchment-dim italic">
            {turnDropped
              ? strings.onlineDropped(current.name)
              : strings.onlineWaitingTurnOf(current.name)}
          </p>
          {onSkipTurn && (
            <button id="skip-btn" onClick={onSkipTurn} className="btn-quiet mt-2">
              {strings.onlineSkipTurn}
            </button>
          )}
        </div>
      ) : (
        <button
          id="pass-btn"
          onClick={handlePass}
          disabled={locked}
          // Pinned while a long card scrolls: planting is always an option.
          className={
            "btn-token text-lg mt-1 sticky z-20 bottom-[max(0.75rem,env(safe-area-inset-bottom))] " +
            (pot >= BIG_POT && !locked ? "hot-pot" : "")
          }
        >
          {pot > 0 ? strings.passWith(pot) : strings.pass}
        </button>
      )}

      {flyingDots.map((dot) => (
        <span
          key={dot.id}
          className="score-dot w-3.5 h-3.5 bg-gradient-to-r from-brass-hi to-brass rounded-full shadow-[0_0_8px_rgba(240,200,105,0.85)] z-50 fixed pointer-events-none left-0 top-0"
          style={{
            "--start-x": `${dot.startX}px`,
            "--start-y": `${dot.startY}px`,
            "--end-x": `${dot.endX}px`,
            "--end-y": `${dot.endY}px`,
            animationDelay: `${dot.delay}ms`,
          } as React.CSSProperties}
        />
      ))}

      {/* Inline by default; a fixed HUD panel in the top-right on wide screens
          (xl+, where it clears the centered game column). */}
      <div className="xl:fixed xl:top-4 xl:right-4 xl:z-40 xl:w-72">
        {state.cardLimit !== null ? (
          <div
            id="scoreboard-panel"
            className="panel px-4 py-3 flex items-center justify-between gap-3 text-sm text-parchment-dim tabular-nums"
          >
            <span>{strings.runProgress(state.history.length + 1, state.cardLimit)}</span>
            {bestScore !== null && <span>{strings.runBest(bestScore)}</span>}
            <span className="font-display text-lg font-bold text-parchment">
              {current.score} {strings.points}
            </span>
          </div>
        ) : (
          <Scoreboard
            players={state.players}
            currentPlayerIndex={state.currentPlayerIndex}
            targetScore={state.targetScore}
          />
        )}
      </div>

      {confirmingPass && (
        <ConfirmDialog
          message={strings.passNoPointsConfirm}
          confirmLabel={strings.passConfirmYes}
          cancelLabel={strings.passConfirmNo}
          onConfirm={() => {
            setConfirmingPass(false);
            doPass();
          }}
          onCancel={() => setConfirmingPass(false)}
        />
      )}

      {judgingAnswerOption !== null && !state.answerShown && canInteract && (
        <SayPanel
          option={judgingAnswerOption}
          onShow={() => dispatch({ type: "SHOW_ANSWER", turn: state.turn })}
        />
      )}

      {judgingAnswerOption !== null && state.answerShown && canInteract && (
        <JudgePanel
          option={judgingAnswerOption}
          onVerdict={(correct) =>
            dispatch({ type: "JUDGE_ANSWER", turn: state.turn, correct })
          }
        />
      )}

      {choosingChoiceOption !== null && isChoiceCard(card) && canInteract && (
        <ChoicePanel
          option={choosingChoiceOption}
          labels={card.labels}
          onChoose={(label) =>
            dispatch({ type: "CHOOSE_LABEL", turn: state.turn, label })
          }
        />
      )}

    </div>
  );
}
