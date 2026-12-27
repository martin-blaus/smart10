import { useEffect, useState } from "react";
import { collection, onSnapshot, doc, updateDoc } from "firebase/firestore";
import { db } from "../firebase/config";

// Hidden card-review screen (reached via ?review=1). Lists Firestore cards
// sorted by dislikes so bad cards surface first, and lets an admin soft-disable
// or edit them. Not security-gated — it's a fun game and the route is unlinked.

interface AdminOption {
  text: string;
  correct?: boolean;
  answer?: string;
  label?: string;
  info?: string;
}

interface AdminCard {
  id: string;
  category?: string;
  question: string;
  type?: string;
  labels?: string[];
  options: AdminOption[];
  likesCount?: number;
  dislikesCount?: number;
  disabled?: boolean;
}

export function AdminReviewScreen() {
  const [cards, setCards] = useState<AdminCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AdminCard | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, "cards"), (snap) => {
      const list: AdminCard[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<AdminCard, "id">) }));
      list.sort((a, b) => (b.dislikesCount ?? 0) - (a.dislikesCount ?? 0));
      setCards(list);
      setLoading(false);
    });
    return unsub;
  }, []);

  const toggleDisabled = async (card: AdminCard) => {
    setSavingId(card.id);
    try {
      await updateDoc(doc(db, "cards", card.id), {
        disabled: !card.disabled,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error(e);
    } finally {
      setSavingId(null);
    }
  };

  const startEdit = (card: AdminCard) => {
    setEditingId(card.id);
    setDraft(JSON.parse(JSON.stringify(card)) as AdminCard);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
  };

  const setOpt = (i: number, field: keyof AdminOption, value: string) => {
    setDraft((prev) =>
      prev
        ? { ...prev, options: prev.options.map((o, j) => (j === i ? { ...o, [field]: value } : o)) }
        : prev,
    );
  };

  const saveEdit = async () => {
    if (!draft) return;
    setSavingId(draft.id);
    try {
      await updateDoc(doc(db, "cards", draft.id), {
        question: draft.question,
        options: draft.options,
        updatedAt: new Date().toISOString(),
      });
      cancelEdit();
    } catch (e) {
      console.error(e);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="min-h-screen px-4 py-8 max-w-2xl mx-auto">
      <h1 className="font-display text-2xl font-bold text-parchment mb-1">Revisión de cartas</h1>
      <p className="text-parchment-dim text-sm mb-6">
        Ordenadas por 👎. Deshabilitá o editá las malas. {cards.length} cartas.
      </p>

      {loading && <p className="text-parchment-dim text-sm">Cargando…</p>}
      {!loading && cards.length === 0 && (
        <p className="text-parchment-dim text-sm">
          No hay cartas en Firestore. Corré el seed desde el panel dev (⚙) primero.
        </p>
      )}

      <div className="flex flex-col gap-3">
        {cards.map((card) => {
          const editing = editingId === card.id;
          const view = editing && draft ? draft : card;
          return (
            <div
              key={card.id}
              className={"panel p-4 border " + (card.disabled ? "border-wrong/40 opacity-60" : "border-brass/15")}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="eyebrow text-brass-deep text-xs">{card.category}</span>
                <span className="text-xs text-parchment-dim tabular-nums shrink-0">
                  👍 {card.likesCount ?? 0} · 👎 {card.dislikesCount ?? 0}
                </span>
              </div>

              {editing && draft ? (
                <div className="flex flex-col gap-2">
                  <textarea
                    value={draft.question}
                    onChange={(e) => setDraft({ ...draft, question: e.target.value })}
                    className="field w-full text-sm"
                    rows={2}
                  />
                  {draft.options.map((o, i) => (
                    <div key={i} className="flex flex-col gap-1 border-t border-brass/10 pt-2">
                      <input
                        value={o.text}
                        onChange={(e) => setOpt(i, "text", e.target.value)}
                        placeholder={`Opción ${i + 1}`}
                        className="field w-full text-xs"
                      />
                      {"answer" in o && (
                        <input
                          value={o.answer ?? ""}
                          onChange={(e) => setOpt(i, "answer", e.target.value)}
                          placeholder="Respuesta"
                          className="field w-full text-xs"
                        />
                      )}
                      {"label" in o && (
                        <input
                          value={o.label ?? ""}
                          onChange={(e) => setOpt(i, "label", e.target.value)}
                          placeholder={
                            draft.labels?.length
                              ? `Etiqueta (${draft.labels.join(" / ")})`
                              : "Etiqueta"
                          }
                          className="field w-full text-xs"
                        />
                      )}
                      <input
                        value={o.info ?? ""}
                        onChange={(e) => setOpt(i, "info", e.target.value)}
                        placeholder="Info (opcional)"
                        className="field w-full text-xs"
                      />
                    </div>
                  ))}
                  <div className="flex gap-2 mt-1">
                    <button onClick={cancelEdit} className="btn-quiet flex-1 text-sm">
                      Cancelar
                    </button>
                    <button
                      onClick={saveEdit}
                      disabled={savingId === card.id}
                      className="btn-brass flex-1 text-sm"
                    >
                      Guardar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-parchment text-sm font-semibold mb-3">{view.question}</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => toggleDisabled(card)}
                      disabled={savingId === card.id}
                      className="btn-quiet flex-1 text-sm"
                    >
                      {card.disabled ? "Habilitar" : "Deshabilitar"}
                    </button>
                    <button onClick={() => startEdit(card)} className="btn-quiet flex-1 text-sm">
                      Editar
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
