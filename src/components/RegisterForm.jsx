import React, { useRef, useState } from "react";
import { useWedding } from "../context/WeddingContext";
import { castProtego } from "./magic/spells";
import { Info, UserPlus } from "lucide-react";
import confetti from "canvas-confetti";

const inputClass =
  "w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 transition-colors";

// Reads ?invite=CODE from the link the family shared.
export const inviteCodeFromUrl = () => {
  try {
    return new URLSearchParams(window.location.search).get("invite") || "";
  } catch {
    return "";
  }
};

/** Guest self-registration: creates a Firebase login and member profile. */
export const RegisterForm = ({ cardRef }) => {
  const { registerGuest } = useWedding();
  const [form, setForm] = useState(() => ({
    name: "",
    phone: "",
    side: "groom",
    username: "",
    password: "",
    confirm: "",
    inviteCode: inviteCodeFromUrl()
  }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const localRef = useRef(null);
  const shield = () => castProtego(cardRef?.current || localRef.current);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirm) {
      setError("The two passwords don't match.");
      shield();
      return;
    }
    setBusy(true);
    setError("");
    const result = await registerGuest(form);
    setBusy(false);
    if (!result.success) {
      setError(result.message);
      shield();
      return;
    }
    confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 }, colors: ["#0F4C81", "#D4AF37", "#2E6F40", "#F8F5EF"], disableForReducedMotion: true });
  };

  return (
    <form ref={localRef} onSubmit={submit} className="space-y-3" aria-label="Register as a wedding guest">
      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-950/60 border border-red-500/50 text-red-200 text-xs flex items-center gap-2">
          <Info className="w-4 h-4 text-red-400 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block sm:col-span-2">
          <span className="block text-xs font-semibold text-slate-300 mb-1">Your full name *</span>
          <input id="reg-name" required maxLength={120} autoComplete="name" value={form.name} onChange={set("name")} placeholder="e.g. Suresh Nayak" className={inputClass} />
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-slate-300 mb-1">Phone (optional)</span>
          <input id="reg-phone" type="tel" maxLength={20} autoComplete="tel" value={form.phone} onChange={set("phone")} placeholder="+91 98765 43210" className={inputClass} />
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-slate-300 mb-1">You are with</span>
          <select id="reg-side" value={form.side} onChange={set("side")} className={inputClass}>
            <option value="groom">Groom's side (Harshith)</option>
            <option value="bride">Bride's side (Nidhi)</option>
            <option value="both">Both families</option>
          </select>
        </label>
        <label className="block sm:col-span-2">
          <span className="block text-xs font-semibold text-slate-300 mb-1">Choose a username *</span>
          <input
            id="reg-username"
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={form.username}
            onChange={(e) => setForm((f) => ({ ...f, username: e.target.value.toLowerCase().replace(/\s+/g, "_") }))}
            placeholder="e.g. suresh_nayak"
            className={inputClass}
          />
          <span className="block text-[10px] text-slate-500 mt-1">3–40 characters: letters, numbers, dot, dash or underscore. You'll sign in with this.</span>
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-slate-300 mb-1">Password *</span>
          <input id="reg-password" type="password" required minLength={6} autoComplete="new-password" value={form.password} onChange={set("password")} className={inputClass} />
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-slate-300 mb-1">Repeat password *</span>
          <input id="reg-confirm" type="password" required minLength={6} autoComplete="new-password" value={form.confirm} onChange={set("confirm")} className={inputClass} />
        </label>
        <label className="block sm:col-span-2">
          <span className="block text-xs font-semibold text-slate-300 mb-1">Invitation code *</span>
          <input
            id="reg-invite"
            required
            autoCapitalize="characters"
            spellCheck={false}
            value={form.inviteCode}
            onChange={(e) => setForm((f) => ({ ...f, inviteCode: e.target.value.toUpperCase() }))}
            placeholder="From your invitation message"
            className={`${inputClass} font-mono tracking-widest`}
          />
        </label>
      </div>
      <button
        type="submit"
        disabled={busy}
        className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#0F4C81] via-[#D4AF37] to-[#2E6F40] hover:opacity-95 text-slate-950 font-bold text-sm tracking-wide shadow-lg flex items-center justify-center gap-2 disabled:opacity-60"
      >
        {busy ? <span className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" /> : <UserPlus className="w-4 h-4" />}
        <span>{busy ? "Creating your account…" : "Create my account & enter"}</span>
      </button>
    </form>
  );
};
