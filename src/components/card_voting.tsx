import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase/config";
import { voteCard, getUserCardVote } from "../firebase/voting";
import { strings } from "../i18n/strings";

interface Props {
  cardId: string;
  userId: string | null;
}

export function CardVoting({ cardId, userId }: Props) {
  const [likes, setLikes] = useState(0);
  const [dislikes, setDislikes] = useState(0);
  const [userVote, setUserVote] = useState<"like" | "dislike" | null>(null);
  const [voting, setVoting] = useState(false);

  // Subscribe to live card counts
  useEffect(() => {
    if (!cardId) return;
    const cardRef = doc(db, "cards", cardId);
    
    const unsubscribe = onSnapshot(cardRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setLikes(data.likesCount || 0);
        setDislikes(data.dislikesCount || 0);
      }
    });

    return unsubscribe;
  }, [cardId]);

  // Fetch initial user vote
  useEffect(() => {
    if (!userId || !cardId) return;
    getUserCardVote(userId, cardId)
      .then(setUserVote)
      .catch(console.error);
  }, [cardId, userId]);

  const handleVote = async (type: "like" | "dislike") => {
    if (!userId || voting) return;
    setVoting(true);
    
    // Optimistic UI update
    const previousVote = userVote;
    const newVote = previousVote === type ? null : type;
    setUserVote(newVote);

    try {
      await voteCard(userId, cardId, type);
    } catch (err) {
      console.error("Error setting vote:", err);
      // Revert on error
      setUserVote(previousVote);
    } finally {
      setVoting(false);
    }
  };

  if (!userId) return null;

  const options = [
    { type: "like" as const, icon: "👍", count: likes, label: strings.onlineLikes },
    { type: "dislike" as const, icon: "👎", count: dislikes, label: strings.onlineDislikes },
  ];

  return (
    <div className="w-full flex items-center justify-center gap-2">
      <span className="text-parchment-dim text-sm mr-1">{strings.votePrompt}</span>
      {options.map(({ type, icon, count, label }) => (
        <button
          key={type}
          onClick={() => handleVote(type)}
          disabled={voting}
          aria-pressed={userVote === type}
          aria-label={`${label} (${count})`}
          className={
            "min-h-11 px-3.5 rounded-full border flex items-center gap-1.5 text-sm tabular-nums select-none cursor-pointer transition-colors " +
            (userVote === type
              ? "bg-brass/25 border-brass text-parchment font-bold"
              : "border-parchment/20 text-parchment-dim hover:text-parchment")
          }
        >
          <span aria-hidden="true">{icon}</span>
          {count}
        </button>
      ))}
    </div>
  );
}
