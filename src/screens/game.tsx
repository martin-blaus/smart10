import { useEffect, useRef, useState } from "react";
import type { Action, GameState } from "../types";
import { getCard } from "../game/deck";
import { targetReachedBy } from "../game/logic";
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
import { TurnTransition } from "../components/turn_transition";
import { JudgePanel } from "../components/judge_panel";
import { ChoicePanel } from "../components/choice_panel";
import { ConfirmDialog } from "../components/confirm_dialog";
import { sounds } from "../sounds";
import { GameMenu } from "../components/game_menu";
import { useWakeLock } from "../hooks/useWakeLock";
import { useTurnFlow } from "../hooks/useTurnFlow";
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
}

export function GameScreen({
  state,
  dispatch,
  userId = null,
  online = false,
  isMyTurn = true,
  isHost = true,
  onRestart,
  onQuit,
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
  const { overlay, skip } = useTurnFlow(state, dispatch, {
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
  const [animatingBanking, setAnimatingBanking] = useState(false);

  const animateFlyingDots = (
    srcId: string,
    destId: string,
    count: number,
    baseDelay = 0,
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
      delay: baseDelay + i * 120,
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

  // The clock covers the player's thinking time, including the label pick on a
  // choice card. On an answer card the pick ends it: the table is judging.
  const timeLeft = useBlitzClock(
    state.turn,
    state.blitz &&
      state.phase === "playing" &&
      canInteract &&
      overlay === null &&
      !confirmingPass &&
      // Online the others are waiting, so the menu is no way to buy time.
      !(menuOpen && !online) &&
      !animatingBanking &&
      !(judged && state.pendingOptionIndex !== null),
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

  // Between turns, or while points fly to the board, nobody can act.
  const locked =
    state.phase !== "playing" ||
    overlay !== null ||
    animatingBanking ||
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
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (current.pendingPoints === 0) {
      setConfirmingPass(true);
      return;
    }

    if (reducedMotion) {
      doPass();
      return;
    }

    setAnimatingBanking(true);
    sounds.bankPointFly(current.pendingPoints);
    animateFlyingDots("pass-btn", "scoreboard-panel", current.pendingPoints);

    bankTimeoutRef.current = setTimeout(() => {
      doPass();
      setFlyingDots([]);
      setAnimatingBanking(false);
    }, current.pendingPoints * 120 + 500);
  };

  const handleNextCard = () => {
    if (online && !isHost) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const activeBankers = state.players.filter((p) => p.roundStatus !== "failed" && p.pendingPoints > 0);

    if (reducedMotion || activeBankers.length === 0) {
      dispatch({ type: "NEXT_ROUND" });
      return;
    }

    setAnimatingBanking(true);
    let maxCount = 0;

    state.players.forEach((p, idx) => {
      if (p.roundStatus !== "failed" && p.pendingPoints > 0) {
        maxCount = Math.max(maxCount, p.pendingPoints);
        sounds.bankPointFly(p.pendingPoints);
        animateFlyingDots(`player-pending-${idx}`, `player-score-${idx}`, p.pendingPoints);
      }
    });

    bankTimeoutRef.current = setTimeout(() => {
      dispatch({ type: "NEXT_ROUND" });
      setFlyingDots([]);
      setAnimatingBanking(false);
    }, maxCount * 120 + 500);
  };

  const menu = (
    <GameMenu
      open={menuOpen}
      onOpenChange={setMenuOpen}
      onRestart={onRestart}
      onQuit={onQuit}
      quitWarning={online ? strings.onlineQuitWarning : undefined}
    />
  );

  if (state.phase === "roundEnd") {
    const finishers = targetReachedBy(state);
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
              onClick={handleNextCard}
              disabled={animatingBanking}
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
      </div>
    );
  }

  return (
    <div className="min-h-screen px-3 sm:px-4 py-3 sm:py-4 max-w-2xl mx-auto flex flex-col gap-3">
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
          <TurnBanner player={current} />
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
        pendingIndex={state.pendingOptionIndex}
        verdicts={state.optionVerdicts}
      />

      {online && !isMyTurn ? (
        <div className="panel text-center py-3 mt-1 rounded-2xl border border-brass/10">
          <p className="text-sm text-parchment-dim italic">
            {strings.onlineWaitingTurnOf(current.name)}
          </p>
        </div>
      ) : (
        <button
          id="pass-btn"
          onClick={handlePass}
          disabled={locked}
          // Pinned while a long card scrolls: planting is always an option.
          className="btn-token text-lg mt-1 sticky z-20 bottom-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {strings.pass}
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
        <Scoreboard
          players={state.players}
          currentPlayerIndex={state.currentPlayerIndex}
          targetScore={state.targetScore}
        />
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

      {judgingAnswerOption !== null && canInteract && (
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

      {overlay && <TurnTransition {...overlay} onSkip={skip} />}
    </div>
  );
}
