import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "../firebase/config";
import { ALL_CARDS } from "../../data";
import { isPlayable } from "../game/card_check";
import { useAdmin } from "../hooks/useAdmin";

// Card-review screen (reached via ?review=1). Lists every card, most disliked
// first, so an admin can disable or edit the bad ones.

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

const CARD =
  "min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center max-w-sm mx-auto";

export function AdminReviewScreen() {
  const { user, isAdmin, signIn, signOut } = useAdmin();
  const [error, setError] = useState<string | null>(null);

  if (user === undefined || (user && isAdmin === null)) {
    return <p className={`${CARD} text-parchment-dim`}>Cargando…</p>;
  }

  if (!user) {
    return (
      <div className={CARD}>
        <h1 className="font-display text-2xl font-bold text-parchment">Revisión de cartas</h1>
        <p className="text-parchment-dim text-sm">Solo para quien administra el juego.</p>
        <button
          onClick={() => {
            setError(null);
            signIn().catch((e) => {
              console.error(e);
              setError("No se pudo iniciar sesión. Probá de nuevo.");
            });
          }}
          className="btn-brass px-6"
        >
          Entrar con Google
        </button>
        {error && <p role="alert" className="text-wrong-hi text-sm">{error}</p>}
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className={CARD}>
        <h1 className="font-display text-2xl font-bold text-parchment">Sin permiso</h1>
        <p className="text-parchment-dim text-sm">
          {user.email} no puede editar cartas. Para darle permiso, creá en Firestore un documento en
          la colección <b>admins</b> con este ID:
        </p>
        <code id="admin-uid" className="panel select-all break-all text-sm text-parchment p-3">{user.uid}</code>
        <button onClick={() => void signOut()} className="btn-quiet">
          Cerrar sesión
        </button>
      </div>
    );
  }

  return <CardReview onSignOut={() => void signOut()} />;
}

function CardReview({ onSignOut }: { onSignOut: () => void }) {
  const [cards, setCards] = useState<AdminCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AdminCard | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The database only holds votes and edits; the cards themselves ship with the
  // app.
  useEffect(() => {
    return onSnapshot(
      collection(db, "cards"),
      (snap) => {
        const stored = new Map(snap.docs.map((d) => [d.id, d.data() as Partial<AdminCard>]));
        const list = ALL_CARDS.map((card): AdminCard => ({ ...card, ...stored.get(card.id) }));
        list.sort((a, b) => (b.dislikesCount ?? 0) - (a.dislikesCount ?? 0));
        setCards(list);
        setLoading(false);
      },
      (e) => {
        console.error(e);
        setError("No se pudieron cargar las cartas.");
        setLoading(false);
      },
    );
  }, []);

  const save = async (id: string, changes: Partial<AdminCard>): Promise<boolean> => {
    setSavingId(id);
    setError(null);
    try {
      const stamped = { ...changes, updatedAt: new Date().toISOString() };
      await setDoc(doc(db, "cards", id), stamped, { merge: true });
      return true;
    } catch (e) {
      console.error(e);
      setError("No se pudo guardar. Probá de nuevo.");
      return false;
    } finally {
      setSavingId(null);
    }
  };

  const toggleDisabled = (card: AdminCard) => save(card.id, { disabled: !card.disabled });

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
    if (!isPlayable(draft)) {
      setError("Faltan datos: revisá la pregunta, las 10 opciones y sus respuestas o etiquetas.");
      return;
    }
    if (await save(draft.id, { question: draft.question, options: draft.options })) cancelEdit();
  };

  return (
    <div className="min-h-screen px-4 py-8 max-w-2xl mx-auto">
      <h1 className="font-display text-2xl font-bold text-parchment mb-1">Revisión de cartas</h1>
      <p className="text-parchment-dim text-sm mb-6">
        Ordenadas por 👎. Deshabilitá o editá las malas. {cards.length} cartas.{" "}
        <button onClick={onSignOut} className="underline">
          Cerrar sesión
        </button>
      </p>

      {loading && <p className="text-parchment-dim text-sm">Cargando…</p>}
      {error && (
        <p role="alert" className="sticky top-2 z-10 mb-3 rounded-xl bg-wrong text-white text-sm p-3">
          {error}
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
                      onClick={() => void toggleDisabled(card)}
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
