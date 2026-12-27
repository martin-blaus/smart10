import { useEffect } from "react";
import { useOnlineGame } from "./sync";
import { OnlineLobbyScreen } from "../screens/online_lobby";
import { GameScreen } from "../screens/game";
import { ResultsScreen } from "../screens/results";
import { leaveGame, leaveRoom, startOnlineGame } from "./room";

interface Props {
  roomCode: string;
  userId: string;
  onLeave: () => void;
}

export default function OnlineGameContainer({ roomCode, userId, onLeave }: Props) {
  const { roomState, gameState, loading, error, dispatch, isHost } = useOnlineGame(roomCode, userId);

  // Someone who left can't take their turns: the host's device gives them up.
  const turnUid = gameState ? roomState?.order[gameState.currentPlayerIndex] : undefined;
  const turnAbandoned = turnUid !== undefined && roomState?.players[turnUid]?.left === true;
  useEffect(() => {
    if (!isHost || !turnAbandoned || gameState?.phase !== "playing") return;
    const { turn, pendingOptionIndex } = gameState;
    void dispatch({ type: pendingOptionIndex === null ? "PASS" : "FORFEIT", turn });
  }, [isHost, turnAbandoned, gameState, dispatch]);

  const handleQuitGame = async () => {
    try {
      if (roomState) await leaveGame(roomCode, userId, roomState);
    } catch (err) {
      console.error("Error leaving game:", err);
    }
    onLeave();
  };

  const handleLeave = async () => {
    try {
      await leaveRoom(roomCode, userId);
    } catch (err) {
      console.error("Error leaving room:", err);
    }
    onLeave();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background px-6">
        <div className="w-10 h-10 border-4 border-brass border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-parchment-dim text-sm italic">Conectando a la sala...</p>
      </div>
    );
  }

  if (error || !roomState) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background px-6 text-center max-w-sm mx-auto">
        <span className="text-4xl mb-4">⚠️</span>
        <h2 className="text-xl font-bold text-parchment mb-2">Error de conexión</h2>
        <p className="text-wrong-hi text-sm mb-6">{error || "La sala no se pudo encontrar."}</p>
        <button onClick={onLeave} className="btn-brass px-8 py-2.5">
          Volver al inicio
        </button>
      </div>
    );
  }

  // 1. Lobby Phase
  if (roomState.status === "lobby") {
    return (
      <OnlineLobbyScreen
        roomCode={roomCode}
        userId={userId}
        roomState={roomState}
        isHost={isHost}
        onLeave={handleLeave}
      />
    );
  }

  // 2. GameOver Phase (handled when game status is finished or state.phase is gameOver)
  if (roomState.status === "finished" || (gameState && gameState.phase === "gameOver")) {
    return (
      <ResultsScreen
        state={gameState!}
        onPlayAgainSame={() => {
          if (isHost) void startOnlineGame(roomCode, roomState);
        }}
        onPlayAgainNew={handleLeave}
        isOnlineHost={isHost}
      />
    );
  }

  // 3. Gameplay Phase
  if (gameState) {
    const currentPlayerUid = roomState.order?.[gameState.currentPlayerIndex];
    const isMyTurn = currentPlayerUid === userId;
    return (
      <GameScreen
        state={gameState}
        dispatch={dispatch}
        userId={userId}
        online
        isMyTurn={isMyTurn}
        isHost={isHost}
        onQuit={handleQuitGame}
      />
    );
  }

  return null;
}
