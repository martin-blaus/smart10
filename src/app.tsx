import React, { useReducer, useState, useEffect, Suspense } from "react";
import { reducer, initialState } from "./game/logic";
import { buildDeck } from "./game/deck";
import { fetchCardOverlay } from "./firebase/card_overlay";
import {
  clearSavedGame,
  isUnderway,
  loadSavedGame,
  saveGame,
  type GameSetup,
} from "./game/saved_game";
import { dailyCardId, dayKey, loadDaily, saveDaily } from "./game/daily";
import { bestRun, recordRun } from "./game/records";
import { getSeenCards } from "./game/seen_cards";
import { SetupScreen } from "./screens/setup";
import { GameScreen } from "./screens/game";
import { ResultsScreen } from "./screens/results";
import { DailyResultScreen } from "./screens/daily_result";
import { AdminReviewScreen } from "./screens/admin_review";
import { signedInUser, useAuth } from "./hooks/useAuth";
import { canReturn, createRoom, joinRoom } from "./online/room";
import {
  clearInvite,
  forgetRoom,
  invitedRoom,
  rememberedRoom,
  rememberRoom,
} from "./online/room_memory";
import { Connecting } from "./components/connecting";

// Lazy load the online game components to preserve bundle size for offline players
const OnlineGameContainer = React.lazy(() => import("./online/OnlineGameContainer"));

// What the game on this device is: a normal one, or the day's card. The two are
// kept apart, so playing the daily card never costs a game in progress.
type Session =
  | { kind: "local"; setup: GameSetup; bestBefore: number | null }
  | { kind: "daily"; day: string };

export default function App() {
  // Hidden admin card-review route. Rendered before anything else so it needs
  // no game state; reachable only via ?review=1.
  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("review") === "1") {
    return <AdminReviewScreen />;
  }
  return <Game />;
}

function Game() {
  const [state, dispatch] = useReducer(reducer, initialState);

  // Refresh the card overlay (disabled flags + edited content) in the
  // background so it's ready for the next game. Failures are non-fatal.
  useEffect(() => {
    fetchCardOverlay().catch(() => {});
  }, []);

  // Firebase Auth and Room states
  const { uid, loading: authLoading } = useAuth();
  const [onlineRoomCode, setOnlineRoomCode] = useState<string | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [joiningState, setJoiningState] = useState(false);
  // A room this device was in when the app closed. An invitation to another one
  // wins over it.
  const [returningTo, setReturningTo] = useState(() => {
    const code = rememberedRoom();
    const invited = invitedRoom();
    return invited && invited !== code ? null : code;
  });

  useEffect(() => {
    if (!returningTo || authLoading) return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout>;
    const attempt = async () => {
      try {
        const seatKept = uid !== null && (await canReturn(returningTo, uid));
        if (cancelled) return;
        if (seatKept) {
          clearInvite();
          setOnlineRoomCode(returningTo);
        } else if (uid) {
          forgetRoom();
        }
        setReturningTo(null);
      } catch {
        // No signal: the seat is still there, so keep trying.
        if (!cancelled) retry = setTimeout(attempt, 2000);
      }
    };
    void attempt();
    return () => {
      cancelled = true;
      clearTimeout(retry);
    };
  }, [returningTo, authLoading, uid]);

  const enterRoom = (code: string) => {
    rememberRoom(code);
    clearInvite();
    setOnlineRoomCode(code);
  };

  const exitRoom = () => {
    forgetRoom();
    setReturningTo(null);
    setOnlineRoomCode(null);
    dispatch({ type: "RESTART" });
  };

  const [session, setSession] = useState<Session | null>(null);

  // Save after every move, so closing or reloading the app never loses a game.
  useEffect(() => {
    if (!session || state.phase === "setup") return;
    if (session.kind === "daily") {
      saveDaily(session.day, state);
    } else if (isUnderway(state)) {
      saveGame({ state, setup: session.setup });
    } else {
      clearSavedGame();
      if (state.cardLimit !== null) recordRun(session.setup, state.players[0].score);
    }
  }, [state, session]);

  const openSession = (setup: GameSetup) =>
    setSession({ kind: "local", setup, bestBefore: bestRun(setup) });

  const start = (setup: GameSetup) => {
    openSession(setup);
    dispatch({
      type: "START_GAME",
      players: setup.players,
      targetScore: setup.target,
      deck: buildDeck(setup.deckChoice, undefined, getSeenCards()),
      blitz: setup.blitz,
      cardLimit: setup.cardLimit,
    });
  };

  const playDaily = (player: { name: string; token: string }) => {
    const day = dayKey(new Date());
    const existing = loadDaily(day);
    setSession({ kind: "daily", day });
    dispatch(
      existing
        ? { type: "RESUME", state: existing }
        : {
            type: "START_GAME",
            players: [player],
            targetScore: 0,
            deck: [dailyCardId(day)],
            blitz: false,
            cardLimit: 1,
          },
    );
  };

  const goHome = () => dispatch({ type: "RESTART" });

  const startOnline = async (
    action: "create" | "join",
    playerName: string,
    playerToken: string,
    roomCode?: string
  ) => {
    setOnlineError(null);
    setJoiningState(true);
    let uid: string;
    try {
      uid = (await signedInUser()).uid;
    } catch (err) {
      console.error(err);
      setOnlineError("No se pudo conectar con el servidor de juego online.");
      setJoiningState(false);
      return;
    }
    try {
      if (action === "create") {
        enterRoom(await createRoom(uid, playerName, playerToken));
      } else {
        if (!roomCode) throw new Error("Por favor, ingresá un código de sala.");
        await joinRoom(roomCode, uid, playerName, playerToken);
        enterRoom(roomCode);
      }
    } catch (err) {
      console.error(err);
      setOnlineError(err instanceof Error ? err.message : "Error al conectar con la sala.");
    } finally {
      setJoiningState(false);
    }
  };

  // Only the explicit act of joining/creating a room blocks the UI. Auth runs
  // in the background so offline solo/multiplayer stays playable even if
  // Firebase is unreachable or not yet configured.
  if (joiningState) return <Connecting />;
  if (returningTo) return <Connecting onCancel={exitRoom} />;

  if (onlineRoomCode && uid) {
    return (
      <Suspense
        fallback={<Connecting />}
      >
        <OnlineGameContainer
          roomCode={onlineRoomCode}
          userId={uid}
          onLeave={exitRoom}
        />
      </Suspense>
    );
  }

  if (state.phase === "setup") {
    const saved = loadSavedGame();
    return (
      <div className="relative">
        {onlineError && (
          <div className="fixed top-4 left-4 right-4 bg-wrong border border-wrong/40 text-parchment px-4 py-3.5 rounded-2xl text-center text-sm z-50 shadow-lg flex items-center justify-between">
            <span className="flex-1 text-center font-medium">{onlineError}</span>
            <button onClick={() => setOnlineError(null)} className="ml-3 text-lg font-bold select-none cursor-pointer">✕</button>
          </div>
        )}
        <SetupScreen
          onStart={start}
          onStartOnline={startOnline}
          savedGame={saved?.state ?? null}
          daily={loadDaily(dayKey(new Date()))}
          onPlayDaily={playDaily}
          onResume={() => {
            if (!saved) return;
            openSession(saved.setup);
            dispatch({ type: "RESUME", state: saved.state });
          }}
        />
      </div>
    );
  }

  if (state.phase === "gameOver") {
    if (session?.kind === "daily") {
      return <DailyResultScreen day={session.day} state={state} onBack={goHome} />;
    }
    return (
      <ResultsScreen
        state={state}
        bestBefore={session?.bestBefore}
        onPlayAgainSame={() => session && start(session.setup)}
        onPlayAgainNew={goHome}
      />
    );
  }

  return (
    <GameScreen
      state={state}
      dispatch={dispatch}
      userId={uid}
      bestScore={session?.kind === "local" ? session.bestBefore : null}
      onRestart={session?.kind === "local" ? () => start(session.setup) : undefined}
      onQuit={goHome}
    />
  );
}

