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
import { SetupScreen } from "./screens/setup";
import { GameScreen } from "./screens/game";
import { ResultsScreen } from "./screens/results";
import { AdminReviewScreen } from "./screens/admin_review";
import { useAuth } from "./hooks/useAuth";
import { generateRoomCode, createRoom, joinRoom } from "./online/room";

// Lazy load the online game components to preserve bundle size for offline players
const OnlineGameContainer = React.lazy(() => import("./online/OnlineGameContainer"));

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

  // What the current local game was started with: saved alongside it, and used
  // to deal again. Null while no local game has been started or resumed.
  const [setup, setSetup] = useState<GameSetup | null>(null);

  // Save after every move, so closing or reloading the app never loses a game.
  useEffect(() => {
    if (!setup) return;
    if (isUnderway(state)) saveGame({ state, setup });
    else if (state.phase === "gameOver") clearSavedGame();
  }, [state, setup]);

  const start = (next: GameSetup) => {
    setSetup(next);
    dispatch({
      type: "START_GAME",
      players: next.players,
      targetScore: next.target,
      deck: buildDeck(next.deckChoice),
      blitz: next.blitz,
    });
  };

  const startOnline = async (
    action: "create" | "join",
    playerName: string,
    playerToken: string,
    roomCode?: string
  ) => {
    if (authLoading) {
      setOnlineError("Conectando con el servidor, probá de nuevo en un momento.");
      return;
    }
    if (!uid) {
      setOnlineError("No se pudo conectar con el servidor de juego online.");
      return;
    }
    setOnlineError(null);
    setJoiningState(true);
    try {
      if (action === "create") {
        const code = generateRoomCode();
        await createRoom(code, uid, playerName, playerToken);
        setOnlineRoomCode(code);
      } else {
        if (!roomCode) throw new Error("Por favor, ingresá un código de sala.");
        await joinRoom(roomCode, uid, playerName, playerToken);
        setOnlineRoomCode(roomCode);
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
  if (joiningState) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background px-6">
        <div className="w-10 h-10 border-4 border-brass border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-parchment-dim text-sm italic">
          Conectando a la sala...
        </p>
      </div>
    );
  }

  if (onlineRoomCode && uid) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex flex-col items-center justify-center bg-background px-6">
            <div className="w-10 h-10 border-4 border-brass border-t-transparent rounded-full animate-spin mb-4" />
            <p className="text-parchment-dim text-sm italic">Cargando sala de juego...</p>
          </div>
        }
      >
        <OnlineGameContainer
          roomCode={onlineRoomCode}
          userId={uid}
          onLeave={() => {
            setOnlineRoomCode(null);
            dispatch({ type: "RESTART" });
          }}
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
          onResume={() => {
            if (!saved) return;
            setSetup(saved.setup);
            dispatch({ type: "RESUME", state: saved.state });
          }}
        />
      </div>
    );
  }

  if (state.phase === "gameOver") {
    return (
      <ResultsScreen
        state={state}
        onPlayAgainSame={() => setup && start(setup)}
        onPlayAgainNew={() => dispatch({ type: "RESTART" })}
      />
    );
  }

  return (
    <GameScreen
      state={state}
      dispatch={dispatch}
      userId={uid}
      onRestart={() => setup && start(setup)}
      onQuit={() => dispatch({ type: "RESTART" })}
    />
  );
}

