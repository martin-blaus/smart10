import { useEffect, useState } from "react";
import { useOnlineGame } from "./sync";
import { usePresence } from "./usePresence";
import { useHeldFor } from "../hooks/useHeldFor";
import { OnlineLobbyScreen } from "../screens/online_lobby";
import { GameScreen } from "../screens/game";
import { ResultsScreen } from "../screens/results";
import { Connecting } from "../components/connecting";
import { strings } from "../i18n/strings";
import { claimHost, isAway, leaveRoom, nextHost, skipPlayer, startOnlineGame } from "./room";

interface Props {
  roomCode: string;
  userId: string;
  onLeave: () => void;
}

// How long someone may be gone before the others can act on it. Long enough for
// a refresh or a patch of bad signal.
const SKIP_AFTER_MS = 8_000;
const REPLACE_HOST_AFTER_MS = 10_000;
// In the lobby nothing is stuck, and the host is often off sending the code.
const REPLACE_LOBBY_HOST_AFTER_MS = 60_000;
const OFFLINE_NOTICE_AFTER_MS = 3_000;

export default function OnlineGameContainer({ roomCode, userId, onLeave }: Props) {
  const { roomState, gameState, loading, error, dispatch, isHost } = useOnlineGame(roomCode, userId);
  const [leaving, setLeaving] = useState(false);
  const me = roomState?.players?.[userId];
  const online = usePresence(roomCode, userId, me);
  const showOffline = useHeldFor(!online, OFFLINE_NOTICE_AFTER_MS);

  // Someone away can't take their turns: the host's device gives them up.
  const turnUid = gameState ? roomState?.order[gameState.currentPlayerIndex] : undefined;
  const turnPlayer = turnUid !== undefined ? roomState?.players[turnUid] : undefined;
  const turnAbandoned = isAway(turnPlayer);
  useEffect(() => {
    if (!isHost || !turnAbandoned || gameState?.phase !== "playing") return;
    const { turn, pendingOptionIndex } = gameState;
    void dispatch({ type: pendingOptionIndex === null ? "PASS" : "FORFEIT", turn });
  }, [isHost, turnAbandoned, gameState, dispatch]);

  const turnDropped = turnPlayer !== undefined && !turnPlayer.connected && !turnAbandoned;
  const canSkip = useHeldFor(online && turnDropped, SKIP_AFTER_MS, turnUid);

  // One agreed heir, so the devices don't race for it.
  const hostUid = roomState?.hostUid;
  const hostGone = hostUid !== undefined && !roomState?.players[hostUid]?.connected;
  const amHeir = roomState !== null && nextHost(roomState) === userId;
  const takeOver = useHeldFor(
    online && hostGone && amHeir,
    roomState?.status === "lobby" ? REPLACE_LOBBY_HOST_AFTER_MS : REPLACE_HOST_AFTER_MS,
    hostUid,
  );
  useEffect(() => {
    if (takeOver && hostUid) claimHost(roomCode, userId, hostUid).catch(console.error);
  }, [takeOver, hostUid, roomCode, userId]);

  const handleLeave = async () => {
    setLeaving(true);
    try {
      await leaveRoom(roomCode, userId);
    } catch (err) {
      console.error("Error leaving room:", err);
    }
    onLeave();
  };

  if (loading || leaving) return <Connecting onCancel={onLeave} />;

  if (error || !roomState || !me || me.left) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background px-6 text-center max-w-sm mx-auto">
        <span className="text-4xl mb-4">⚠️</span>
        <h2 className="text-xl font-bold text-parchment mb-2">{strings.onlineOutTitle}</h2>
        <p className="text-wrong-hi text-sm mb-6">{error || strings.onlineOutBody}</p>
        <button onClick={onLeave} className="btn-brass px-8 py-2.5">
          {strings.backHome}
        </button>
      </div>
    );
  }

  const offlineNotice = showOffline && (
    <p
      role="status"
      className="fixed inset-x-0 top-0 z-50 bg-wrong text-white text-center text-sm font-semibold py-2 px-4"
    >
      {strings.onlineReconnecting}
    </p>
  );

  if (roomState.status === "lobby" || !gameState) {
    return (
      <>
        {offlineNotice}
        <OnlineLobbyScreen
          roomCode={roomCode}
          userId={userId}
          roomState={roomState}
          isHost={isHost}
          onLeave={handleLeave}
        />
      </>
    );
  }

  if (gameState.phase === "gameOver") {
    return (
      <>
        {offlineNotice}
        <ResultsScreen
          state={gameState}
          onPlayAgainSame={() => void startOnlineGame(roomCode, userId)}
          onPlayAgainNew={handleLeave}
          isOnlineHost={isHost}
        />
      </>
    );
  }

  return (
    <>
      {offlineNotice}
      <GameScreen
        state={gameState}
        dispatch={dispatch}
        userId={userId}
        online
        isMyTurn={turnUid === userId}
        isHost={isHost}
        turnDropped={turnDropped}
        onSkipTurn={canSkip && turnUid ? () => void skipPlayer(roomCode, turnUid) : undefined}
        quitWarning={strings.onlineQuitWarning(roomCode)}
        onQuit={handleLeave}
      />
    </>
  );
}
