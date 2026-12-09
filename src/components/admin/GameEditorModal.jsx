import React, { useState } from "react";
import { Plus, Trash2, X, CheckCircle2 } from "lucide-react";
import { castProtego } from "../magic/spells";

const CATEGORIES = [
  ["Trivia", "Couple Trivia"],
  ["Sangeet", "Sangeet / Antakshari"],
  ["Physical Challenge", "Tug of War / Sports"],
  ["Photo Challenge", "Photo Scavenger Hunt"],
  ["Linguistic Fun", "Konkani / Kannada Dialect"],
  ["Interactive Challenge", "Other challenge"]
];

const STATUSES = ["Active", "Upcoming", "Completed"];

const blankQuestion = () => ({ q: "", options: ["", "", "", ""], correct: 0 });

const toDraft = (game) => ({
  title: game?.title || "",
  category: game?.category || "Trivia",
  desc: game?.desc || "",
  pointsPerWin: game?.pointsPerWin ?? 25,
  pointsPerCorrect: game?.pointsPerCorrect ?? 10,
  status: game?.status || "Active",
  questions: (game?.questions || []).map((q) => ({
    q: q.q || "",
    options: [...(q.options || []), "", "", "", ""].slice(0, Math.max(4, (q.options || []).length)),
    correct: Number(q.correct) || 0
  }))
});

// Returns an error message, or null when the draft can be saved.
export const validateGameDraft = (draft) => {
  if (!draft.title.trim()) return "Please give the game a title.";
  const points = Number(draft.pointsPerWin);
  if (!Number.isFinite(points) || points < 1 || points > 500) return "Points for an on-site win must be between 1 and 500.";
  const perCorrect = Number(draft.pointsPerCorrect ?? 10);
  if (draft.questions.length && (!Number.isFinite(perCorrect) || perCorrect < 1 || perCorrect > 100)) {
    return "Points per correct answer must be between 1 and 100.";
  }
  for (let i = 0; i < draft.questions.length; i += 1) {
    const q = draft.questions[i];
    if (!q.q.trim()) return `Question ${i + 1} needs some text.`;
    if (q.options.filter((o) => o.trim()).length < 2) return `Question ${i + 1} needs at least two answers.`;
    if (!q.options[q.correct]?.trim()) return `Pick which answer is correct for question ${i + 1}.`;
  }
  return null;
};

/** Create or edit a game. `game` = null creates a new one. */
export const GameEditorModal = ({ game, onClose, onSave }) => {
  const [draft, setDraft] = useState(() => toDraft(game));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const panelRef = React.useRef(null);

  const set = (field, value) => setDraft((d) => ({ ...d, [field]: value }));
  const setQuestion = (index, patch) =>
    setDraft((d) => ({ ...d, questions: d.questions.map((q, i) => (i === index ? { ...q, ...patch } : q)) }));

  const submit = async (event) => {
    event.preventDefault();
    const problem = validateGameDraft(draft);
    if (problem) {
      setError(problem);
      castProtego(panelRef.current);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({ ...draft, pointsPerWin: Number(draft.pointsPerWin), pointsPerCorrect: Number(draft.pointsPerCorrect) || 10 });
      onClose();
    } catch (err) {
      setError(err?.message || "Could not save the game.");
      castProtego(panelRef.current);
    } finally {
      setSaving(false);
    }
  };

  const input = "w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white focus:border-amber-400 focus:outline-none";

  return (
    <div className="veil-in fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md" role="dialog" aria-modal="true" aria-label={game ? "Edit game" : "Create game"}>
      <div ref={panelRef} className="portkey-in relative w-full max-w-2xl max-h-[90vh] overflow-y-auto custom-scrollbar bg-slate-900 border border-purple-500/50 rounded-3xl p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-playfair text-xl font-bold text-white">{game ? "Edit Game" : "Create New Wedding Challenge"}</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        {game && (
          <p className="text-[11px] text-slate-400">
            Changes are saved to the shared database and appear for every guest straight away.
          </p>
        )}

        <form onSubmit={submit} className="space-y-4 text-xs">
          <label className="block">
            <span className="block text-slate-300 font-semibold mb-1">Challenge title *</span>
            <input id="game-title" type="text" maxLength={140} value={draft.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Scavenger Hunt: Find the Hornbill" className={input} />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-slate-300 font-semibold mb-1">Category</span>
              <select id="game-category" value={draft.category} onChange={(e) => set("category", e.target.value)} className={input}>
                {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                {!CATEGORIES.some(([v]) => v === draft.category) && <option value={draft.category}>{draft.category}</option>}
              </select>
            </label>
            <label className="block">
              <span className="block text-slate-300 font-semibold mb-1">Status</span>
              <select id="game-status" value={draft.status} onChange={(e) => set("status", e.target.value)} className={input}>
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          </div>

          <fieldset className="p-3 rounded-2xl bg-slate-950 border border-amber-500/30 space-y-2">
            <legend className="px-1 text-amber-200 font-semibold">Point allocation</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-slate-300 font-semibold mb-1">Points per correct answer (quiz)</span>
                <input id="game-points-correct" type="number" min="1" max="100" value={draft.pointsPerCorrect} onChange={(e) => set("pointsPerCorrect", e.target.value)} className={`${input} font-mono`} />
              </label>
              <label className="block">
                <span className="block text-slate-300 font-semibold mb-1">Points for an on-site win</span>
                <input id="game-points" type="number" min="1" max="500" value={draft.pointsPerWin} onChange={(e) => set("pointsPerWin", e.target.value)} className={`${input} font-mono`} />
              </label>
            </div>
            <p className="text-[11px] text-slate-400">
              {draft.questions.length
                ? `Quiz: a guest scores up to ${draft.questions.length} × ${Number(draft.pointsPerCorrect) || 0} = ${draft.questions.length * (Number(draft.pointsPerCorrect) || 0)} points, once.`
                : "On-site game: the game master gives this many points to each winner (they can change it per award)."}{" "}
              Every guest can play each game only once.
            </p>
          </fieldset>

          <label className="block">
            <span className="block text-slate-300 font-semibold mb-1">Rules &amp; description</span>
            <textarea id="game-desc" rows="3" maxLength={1000} value={draft.desc} onChange={(e) => set("desc", e.target.value)} placeholder="Instructions for the guests to participate..." className={`${input} resize-none`} />
          </label>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-semibold">Quiz questions ({draft.questions.length})</span>
              <button type="button" onClick={() => set("questions", [...draft.questions, blankQuestion()])} className="py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-200 flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add question
              </button>
            </div>
            {draft.questions.length === 0 && (
              <p className="text-[11px] text-slate-500">No questions: guests see the rules only (good for physical or photo challenges).</p>
            )}
            {draft.questions.map((q, qi) => (
              <fieldset key={qi} className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                <legend className="sr-only">Question {qi + 1}</legend>
                <div className="flex items-center gap-2">
                  <span className="text-amber-300 font-bold">Q{qi + 1}</span>
                  <input
                    type="text"
                    aria-label={`Question ${qi + 1}`}
                    maxLength={300}
                    value={q.q}
                    onChange={(e) => setQuestion(qi, { q: e.target.value })}
                    placeholder="e.g. Where did Harshith and Nidhi first meet?"
                    className={input}
                  />
                  <button type="button" aria-label={`Remove question ${qi + 1}`} onClick={() => set("questions", draft.questions.filter((_, i) => i !== qi))} className="p-2 rounded-lg bg-slate-900 text-slate-400 hover:text-red-300">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oi) => (
                    <label key={oi} className={`flex items-center gap-2 p-1.5 rounded-xl border ${q.correct === oi ? "border-emerald-500/60 bg-emerald-950/30" : "border-slate-800"}`}>
                      <input
                        type="radio"
                        name={`correct-${qi}`}
                        checked={q.correct === oi}
                        onChange={() => setQuestion(qi, { correct: oi })}
                        aria-label={`Answer ${oi + 1} is correct`}
                      />
                      <input
                        type="text"
                        aria-label={`Question ${qi + 1} answer ${oi + 1}`}
                        maxLength={200}
                        value={opt}
                        onChange={(e) => setQuestion(qi, { options: q.options.map((o, i) => (i === oi ? e.target.value : o)) })}
                        placeholder={`Answer ${oi + 1}`}
                        className="flex-1 min-w-0 px-2 py-1.5 bg-transparent text-white focus:outline-none"
                      />
                      {q.correct === oi && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" aria-hidden="true" />}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>

          {error && <p role="alert" className="text-red-300 bg-red-950/50 border border-red-800/60 rounded-xl p-2">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="py-2 px-4 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700">Cancel</button>
            <button type="submit" disabled={saving} className="py-2 px-5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-500 text-white font-bold disabled:opacity-60">
              {saving ? "Saving…" : game ? "Save changes" : "Create game"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
