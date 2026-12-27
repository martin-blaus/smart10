import { doc, writeBatch } from "firebase/firestore";
import { db } from "./config";
import { DATASETS } from "../../data";
import type { Card, DatasetKey } from "../../data";

// Firestore-facing deck copy. Keyed by DatasetKey so registering a dataset
// without describing it here fails the typecheck instead of silently seeding a
// deck doc with a placeholder title.
const DECK_DETAILS: Record<DatasetKey, { title: string; description: string }> = {
  original: {
    title: "Mazo Original",
    description: "Las cartas del Smart10 de verdad: historia, ciencia, cine, música y geografía."
  },
  argentina: {
    title: "Cultura General Argentina",
    description: "Preguntas de cultura, historia, geografía y costumbres de Argentina."
  }
};

export async function seedDatabase() {
  console.log("Starting Firestore database seeding...");
  
  try {
    for (const [deckKey, cards] of Object.entries(DATASETS) as [DatasetKey, Card[]][]) {
      const details = DECK_DETAILS[deckKey];
      
      const deckId = `deck-${deckKey}`;
      const cardIds = cards.map(c => c.id);
      
      // 1. Create/Overwrite Deck Document
      const deckRef = doc(db, "decks", deckId);
      const batch = writeBatch(db);
      
      batch.set(deckRef, {
        id: deckId,
        title: details.title,
        description: details.description,
        cardIds,
        likesCount: 0,
        dislikesCount: 0,
        creatorId: "system",
        createdAt: new Date().toISOString()
      }, { merge: true });
      
      // 2. Create/Overwrite Card Documents
      for (const card of cards) {
        const cardRef = doc(db, "cards", card.id);
        
        // Firestore rejects undefined values, so drop them. Field-agnostic, so
        // a new card type's discriminating field carries through unchanged.
        const cleanedOptions = card.options.map(opt =>
          Object.fromEntries(Object.entries(opt).filter(([, v]) => v !== undefined))
        );

        batch.set(cardRef, {
          id: card.id,
          type: card.type || "boolean",
          category: card.category,
          question: card.question,
          // Choice cards carry the closed label set alongside their options.
          ...('labels' in card ? { labels: card.labels } : {}),
          options: cleanedOptions,
          likesCount: 0,
          dislikesCount: 0,
          disabled: false,
          creatorId: "system",
          createdAt: new Date().toISOString()
        }, { merge: true });
      }
      
      console.log(`Seeding batch for deck: ${deckKey}...`);
      await batch.commit();
      console.log(`Deck ${deckKey} with ${cards.length} cards seeded successfully.`);
    }
    
    console.log("Firestore database seeding completed successfully!");
  } catch (error) {
    console.error("Error seeding Firestore:", error);
  }
}
