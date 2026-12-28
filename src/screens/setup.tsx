import { useState } from "react";
import type { GameState } from "../types";
import type { GameSetup } from "../game/saved_game";
import { TOKENS, freeToken } from "../game/tokens";
import { invitedRoom } from "../online/room_memory";
import { bestRun, RUN_LENGTH } from "../game/records";
import { readStored, writeStored } from "../storage";
import { marksText } from "./daily_result";
import { strings, DECK_LABELS, DECK_CHOICES } from "../i18n/strings";
import type { DeckChoice } from "../game/deck";
import { MuteButton } from "../components/mute_button";
import { Modal } from "../components/modal";
import { HowToPlay } from "../components/how_to_play";
import { ConfirmDialog } from "../components/confirm_dialog";

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 8;
const TARGET_OPTIONS = [10, 15, 20];

// Shared styling for the segmented option toggles (target score, dataset).
const segClass = (selected: boolean, size: string) =>
  `flex-grow flex-shrink basis-[calc(50%-5px)] sm:flex-1 min-h-14 rounded-2xl font-display ${size} font-bold transition-transform active:scale-[0.97] ` +
  (selected ? "btn-brass !px-0" : "panel text-parchment-dim");

import { seedDatabase } from "../firebase/seed";

interface Props {
  onStart: (setup: GameSetup) => void;
  savedGame: GameState | null; // an unfinished local game to offer
  onResume: () => void;
  daily: GameState | null; // today's card, if it was started
  onPlayDaily: (player: { name: string; token: string }) => void;
  onStartOnline: (
    action: "create" | "join",
    playerName: string,
    playerToken: string,
    roomCode?: string,
  ) => void;
}

type Mode = "solo" | "multi" | "online";

const TABLE_KEY = "smart10:table";
const HOW_TO_SEEN_KEY = "smart10:how-to-seen";

// The roster and settings last played with.
interface Table {
  names: string[];
  tokens: string[];
  targetScore: number;
  deckChoice: DeckChoice;
  blitz: boolean;
}

const DEFAULT_TABLE: Table = {
  names: ["", ""],
  tokens: ["🦊", "🦉"],
  targetScore: 15,
  deckChoice: "original",
  blitz: false,
};

const isRoster = (v: unknown): v is string[] =>
  Array.isArray(v) &&
  v.length >= MIN_PLAYERS &&
  v.length <= MAX_PLAYERS &&
  v.every((x) => typeof x === "string");

// Checked field by field: an older version of the app may have written it.
function loadTable(): Table {
  const t = (readStored(TABLE_KEY) ?? {}) as Partial<Table>;
  const rosterOk = isRoster(t.names) && isRoster(t.tokens) && t.names.length === t.tokens.length;
  return {
    names: rosterOk ? t.names! : DEFAULT_TABLE.names,
    tokens: rosterOk ? t.tokens! : DEFAULT_TABLE.tokens,
    targetScore: TARGET_OPTIONS.find((o) => o === t.targetScore) ?? DEFAULT_TABLE.targetScore,
    deckChoice: DECK_CHOICES.find((o) => o === t.deckChoice) ?? DEFAULT_TABLE.deckChoice,
    blitz: t.blitz === true,
  };
}

export function SetupScreen({
  onStart,
  onStartOnline,
  savedGame,
  onResume,
  daily,
  onPlayDaily,
}: Props) {
  const [table] = useState(loadTable);
  const [howToOpen, setHowToOpen] = useState(() => readStored(HOW_TO_SEEN_KEY) !== true);
  const [confirmingReplace, setConfirmingReplace] = useState(false);
  const [invited] = useState(invitedRoom);
  const [step, setStep] = useState<"landing" | "configure">(invited ? "configure" : "landing");
  const [mode, setMode] = useState<Mode>(invited ? "online" : "multi");
  const [showDevPanel, setShowDevPanel] = useState(false);
  const [names, setNames] = useState<string[]>(table.names);
  const [tokens, setTokens] = useState<string[]>(table.tokens);
  const [targetScore, setTargetScore] = useState(table.targetScore);
  const [datasetKey, setDatasetKey] = useState<DeckChoice>(table.deckChoice);
  const [blitz, setBlitz] = useState(table.blitz);
  const [onlineAction, setOnlineAction] = useState<"create" | "join">(invited ? "join" : "create");
  const [roomCodeInput, setRoomCodeInput] = useState(invited ?? "");
  const [seedingState, setSeedingState] = useState<"idle" | "loading" | "success" | "error">("idle");

  const handleSeed = async () => {
    setSeedingState("loading");
    try {
      await seedDatabase();
      setSeedingState("success");
    } catch (err) {
      console.error(err);
      setSeedingState("error");
    }
  };

  const setName = (i: number, value: string) =>
    setNames((prev) => prev.map((n, j) => (j === i ? value : n)));

  const addPlayer = () => {
    if (names.length < MAX_PLAYERS) {
      setNames((prev) => [...prev, ""]);
      setTokens((prev) => [
        ...prev,
        freeToken(prev),
      ]);
    }
  };

  const removePlayer = (i: number) => {
    if (names.length > MIN_PLAYERS) {
      setNames((prev) => prev.filter((_, j) => j !== i));
      setTokens((prev) => prev.filter((_, j) => j !== i));
    }
  };

  const cycleToken = (i: number) => {
    setTokens((prev) => {
      const taken = new Set(prev.filter((_, j) => j !== i));
      const start = TOKENS.indexOf(prev[i]);
      // Advance to the next emoji not already claimed by another player.
      for (let step = 1; step <= TOKENS.length; step++) {
        const cand = TOKENS[(start + step) % TOKENS.length];
        if (!taken.has(cand)) {
          return prev.map((tok, j) => (j === i ? cand : tok));
        }
      }
      return prev;
    });
  };

  const trimmed = names.map(
    (n, i) => n.trim() || strings.setupPlayerPlaceholder(i + 1),
  );
  const canStart =
    mode === "online"
      ? (names[0].trim().length > 0 && (onlineAction === "create" || roomCodeInput.trim().length === 4))
      : (mode === "solo" || names.length >= MIN_PLAYERS);

  const rules = {
    target: targetScore,
    deckChoice: datasetKey,
    blitz,
    cardLimit: mode === "solo" ? RUN_LENGTH : null,
  };
  const best = mode === "solo" ? bestRun({ ...rules, players: [] }) : null;

  const pickMode = (m: Mode) => {
    setMode(m);
    setStep("configure");
  };

  const closeHowTo = () => {
    writeStored(HOW_TO_SEEN_KEY, true);
    setHowToOpen(false);
  };

  const handleStart = () => {
    writeStored(TABLE_KEY, { names, tokens, targetScore, deckChoice: datasetKey, blitz } satisfies Table);
    if (mode === "online") {
      const pName = names[0].trim() || strings.setupPlayerPlaceholder(1);
      const pToken = tokens[0] || "🦊";
      onStartOnline(
        onlineAction,
        pName,
        pToken,
        onlineAction === "join" ? roomCodeInput.trim().toUpperCase() : undefined
      );
      return;
    }
    const playerNames =
      mode === "solo"
        ? [names[0].trim() || strings.setupPlayerPlaceholder(1)]
        : trimmed;
    const playersPayload = playerNames.map((name, i) => ({
      name,
      token: tokens[i] || "🦊",
    }));
    onStart({ ...rules, players: playersPayload });
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-5 py-10 relative">
      <div className="absolute top-4 right-4 z-10">
        <MuteButton />
      </div>
      <div className="text-center mb-9">
        <span className="eyebrow text-brass block mb-1">
          Juego de preguntas
        </span>
        <h1 className="text-[clamp(2.25rem,11vw,3rem)] font-bold text-parchment tracking-tight leading-none">
          {strings.appTitle}
        </h1>
        <p className="text-parchment-dim text-sm max-w-xs mx-auto mt-3">
          {strings.tagline}
        </p>
      </div>

      <div className="w-full max-w-sm">
        {step === "landing" ? (
          <div className="flex flex-col gap-3">
            {savedGame && (
              <button
                id="resume-btn"
                onClick={onResume}
                className="panel !border-brass/60 w-full min-h-16 px-5 py-3 text-center cursor-pointer active:scale-[0.97] transition-transform"
              >
                <span className="block font-display text-lg font-bold text-brass-hi">
                  {strings.resumeGame}
                </span>
                <span className="block text-sm text-parchment-dim wrap-anywhere">
                  {strings.resumeSummary(
                    savedGame.players.map((p) => `${p.token} ${p.name} ${p.score}`).join(" · "),
                    savedGame.usedCardIds.length,
                  )}
                </span>
              </button>
            )}
            <button
              id="daily-btn"
              onClick={() =>
                onPlayDaily({
                  name: names[0].trim() || strings.setupPlayerPlaceholder(1),
                  token: tokens[0],
                })
              }
              className="panel !border-brass/60 w-full min-h-16 px-5 py-3 mb-3 text-center cursor-pointer active:scale-[0.97] transition-transform"
            >
              <span className="block font-display text-lg font-bold text-brass-hi">
                {strings.dailyTitle}
              </span>
              <span className="block text-sm text-parchment-dim wrap-anywhere">
                {daily === null
                  ? strings.dailyNew
                  : daily.phase === "gameOver"
                    ? strings.dailyDone(marksText(daily), daily.players[0].score)
                    : strings.dailyUnderway}
              </span>
            </button>
            {(["solo", "multi", "online"] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => pickMode(m)}
                className="btn-brass w-full min-h-16 text-lg font-display font-bold transition-transform active:scale-[0.97]"
              >
                {m === "solo" ? strings.modeSolo : m === "multi" ? strings.modeMulti : strings.modeOnline}
              </button>
            ))}
            <button onClick={() => setHowToOpen(true)} className="btn-quiet w-full">
              {strings.howToTitle}
            </button>
          </div>
        ) : (
        <>
        <button
          onClick={() => setStep("landing")}
          className="btn-quiet !min-h-9 !py-1.5 !px-3 text-xs mb-4 self-start"
        >
          ← {strings.back}
        </button>

        {mode === "online" ? (
          <>
            <h2 className="eyebrow text-parchment-dim mt-8 mb-2.5">
              Tu nombre y avatar
            </h2>
            <div className="flex gap-2 items-center w-full mb-6">
              <button
                onClick={() => cycleToken(0)}
                className="panel w-12 h-12 flex items-center justify-center text-xl shrink-0 rounded-2xl select-none cursor-pointer border border-brass/25 active:scale-95"
                aria-label="Cambiar avatar de emoji"
              >
                {tokens[0]}
              </button>
              <input
                value={names[0]}
                onChange={(e) => setName(0, e.target.value)}
                placeholder={strings.setupPlayerPlaceholder(1)}
                maxLength={20}
                className="field flex-1 min-w-0"
              />
            </div>

            <div className="flex gap-2.5 mb-6">
              {(["create", "join"] as const).map((act) => (
                <button
                  key={act}
                  onClick={() => setOnlineAction(act)}
                  aria-pressed={onlineAction === act}
                  className={`flex-grow flex-shrink basis-[calc(50%-5px)] min-h-12 rounded-xl font-display text-xs font-bold transition-transform active:scale-[0.95] ` +
                    (onlineAction === act ? "btn-brass !px-0" : "panel text-parchment-dim")}
                >
                  {act === "create" ? strings.onlineCreateRoom : strings.onlineJoinRoom}
                </button>
              ))}
            </div>

            {onlineAction === "join" && (
              <div className="flex flex-col gap-2 mb-6">
                <label htmlFor="room-code-input" className="eyebrow text-parchment-dim text-xs">
                  {strings.onlineRoomCode} (4 letras)
                </label>
                <input
                  id="room-code-input"
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase().slice(0, 4))}
                  placeholder="CODE"
                  maxLength={4}
                  autoComplete="off"
                  autoFocus={!invited}
                  className="field w-full text-center font-mono text-xl tracking-widest"
                />
              </div>
            )}

            <button
              onClick={handleStart}
              disabled={!canStart}
              className="btn-brass w-full text-lg"
            >
              {onlineAction === "create" ? strings.onlineCreateRoom : strings.onlineJoinRoom}
            </button>
          </>
        ) : (
          <>
            <h2 className="eyebrow text-parchment-dim mt-8 mb-2.5">
              {mode === "solo" ? strings.setupSoloName : strings.setupPlayers}
            </h2>
            {mode === "solo" ? (
              <div className="flex gap-2 items-center w-full">
                <button
                  onClick={() => cycleToken(0)}
                  className="panel w-12 h-12 flex items-center justify-center text-xl shrink-0 rounded-2xl select-none cursor-pointer border border-brass/25 active:scale-95"
                  aria-label="Cambiar avatar de emoji"
                >
                  {tokens[0]}
                </button>
                <input
                  value={names[0]}
                  onChange={(e) => setName(0, e.target.value)}
                  placeholder={strings.setupPlayerPlaceholder(1)}
                  maxLength={20}
                  className="field flex-1 min-w-0"
                />
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  {names.map((name, i) => (
                    <div key={i} className="flex gap-2 items-center w-full">
                      <button
                        onClick={() => cycleToken(i)}
                        className="panel w-12 h-12 flex items-center justify-center text-xl shrink-0 rounded-2xl select-none cursor-pointer border border-brass/25 active:scale-95"
                        aria-label="Cambiar avatar de emoji"
                      >
                        {tokens[i]}
                      </button>
                      <input
                        value={name}
                        onChange={(e) => setName(i, e.target.value)}
                        placeholder={strings.setupPlayerPlaceholder(i + 1)}
                        maxLength={20}
                        className="field flex-1 min-w-0"
                      />
                      {names.length > MIN_PLAYERS && (
                        <button
                          onClick={() => removePlayer(i)}
                          className="btn-quiet w-12 h-12 !p-0 shrink-0 rounded-full flex items-center justify-center text-sm"
                          aria-label={strings.setupRemovePlayer}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {names.length < MAX_PLAYERS && (
                  <button onClick={addPlayer} className="btn-quiet w-full mt-2.5">
                    + {strings.setupAddPlayer}
                  </button>
                )}
              </>
            )}

            {mode === "solo" ? (
              <p className="mt-6 text-center text-parchment-dim">
                {strings.soloRunIntro(RUN_LENGTH)}
                {best !== null && (
                  <strong className="block text-brass-hi">{strings.runBest(best)}</strong>
                )}
              </p>
            ) : (
              <>
                <h2 className="eyebrow text-parchment-dim mt-8 mb-2.5">
                  {strings.setupTargetScore}
                </h2>
                <div className="flex gap-2.5">
                  {TARGET_OPTIONS.map((t) => (
                    <button
                      key={t}
                      onClick={() => setTargetScore(t)}
                      aria-pressed={targetScore === t}
                      className={segClass(targetScore === t, "text-2xl")}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </>
            )}

            <h2 className="eyebrow text-parchment-dim mt-8 mb-2.5">
              {strings.setupDataset}
            </h2>
            <div className="flex flex-wrap sm:flex-nowrap gap-2.5">
              {DECK_CHOICES.map((key) => (
                <button
                  key={key}
                  onClick={() => setDatasetKey(key)}
                  aria-pressed={datasetKey === key}
                  className={segClass(datasetKey === key, "text-sm sm:text-base")}
                >
                  {DECK_LABELS[key]}
                </button>
              ))}
            </div>

            <h2 className="eyebrow text-parchment-dim mt-8 mb-2.5">
              {strings.setupBlitz}
            </h2>
            <div className="flex gap-2.5">
              {[false, true].map((val) => (
                <button
                  key={val ? "yes" : "no"}
                  onClick={() => setBlitz(val)}
                  aria-pressed={blitz === val}
                  className={segClass(blitz === val, "text-base")}
                >
                  {val ? strings.blitzActive : strings.blitzInactive}
                </button>
              ))}
            </div>

            <button
              onClick={savedGame ? () => setConfirmingReplace(true) : handleStart}
              disabled={!canStart}
              className="btn-brass w-full mt-8 text-lg"
            >
              {strings.setupStart}
            </button>
            {!canStart && (
              <p className="text-wrong-hi text-xs text-center mt-2.5">
                {strings.setupMinPlayers}
              </p>
            )}
          </>
        )}
        </>
        )}
      </div>

      {howToOpen && (
        <Modal label={strings.howToTitle} onClose={closeHowTo}>
          <HowToPlay onDone={closeHowTo} />
        </Modal>
      )}
      {confirmingReplace && (
        <ConfirmDialog
          message={strings.replaceSavedConfirm}
          confirmLabel={strings.replaceSavedYes}
          cancelLabel={strings.cancel}
          onConfirm={handleStart}
          onCancel={() => setConfirmingReplace(false)}
        />
      )}

      {window.location.hostname === "localhost" && (
        <div className="absolute bottom-3 left-3 z-10">
          <button
            onClick={() => setShowDevPanel((v) => !v)}
            className="text-parchment-dim/40 hover:text-parchment-dim text-lg leading-none p-1"
            aria-label="Panel de desarrollo"
          >
            ⚙
          </button>
          {showDevPanel && (
            <div className="panel mt-2 p-3 flex flex-col gap-2 items-center border border-brass/20">
              <span className="eyebrow text-brass text-xs">Administración Dev</span>
              <button
                onClick={handleSeed}
                disabled={seedingState === "loading"}
                className="btn-quiet text-xs font-semibold py-2 px-4 rounded-xl border border-brass/25 active:scale-95"
              >
                {seedingState === "loading"
                  ? strings.onlineSeeding
                  : seedingState === "success"
                  ? strings.onlineSeedSuccess
                  : seedingState === "error"
                  ? strings.onlineSeedError
                  : strings.onlineSeedDb}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
