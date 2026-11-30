import React, { useEffect, useState } from "react";
import { useWedding } from "../../context/WeddingContext";
import { generateInviteCode, normalizeInviteCode } from "../../services/accounts";
import { Copy, Check, MessageSquare, RefreshCw, UserPlus } from "lucide-react";

/** Admin control for guest self-registration (stored in config/invite). */
export const InviteSettingsPanel = () => {
  const { inviteSettings, saveInviteSettings, users, weddingDetails, notify } = useWedding();
  const [enabled, setEnabled] = useState(false);
  const [code, setCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setEnabled(Boolean(inviteSettings?.enabled));
    setCode(inviteSettings?.code || "");
  }, [inviteSettings]);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const savedCode = inviteSettings?.code || "";
  const link = savedCode ? `${origin}/?invite=${encodeURIComponent(savedCode)}` : "";
  const dirty = enabled !== Boolean(inviteSettings?.enabled) || normalizeInviteCode(code) !== savedCode;
  const selfRegistered = users.filter((u) => u.selfRegistered).length;

  const save = async () => {
    const clean = normalizeInviteCode(code);
    if (enabled && clean.length < 4) {
      notify("Please use an invitation code of at least 4 characters.", "error");
      return;
    }
    setSaving(true);
    try {
      await saveInviteSettings({ enabled, code: clean });
    } catch {
      /* toast already shown */
    } finally {
      setSaving(false);
    }
  };

  const message = `✨ *${weddingDetails.couple} – Wedding Portal* ✨\n\nNamaste! Create your guest login here:\n🔗 ${link}\n🔑 Invitation code: *${savedCode}*\n\nPick your own username and password, then explore the ceremonies, photos and games!`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify("Couldn't copy to the clipboard.", "error");
    }
  };

  return (
    <div className="p-5 rounded-3xl bg-slate-900/90 border border-[#D4AF37]/40 shadow-xl space-y-4" data-testid="invite-settings">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-playfair text-lg font-bold text-white flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-amber-300" /> Guest self-registration
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-xl">
            Guests create their own login with the invitation code below. Their name, phone, side and username are saved
            in Firebase and appear in this list. Close registration or change the code at any time.
          </p>
        </div>
        <span className="text-[11px] px-2.5 py-1 rounded-full bg-slate-950 border border-slate-700 text-slate-300">
          {selfRegistered} guest{selfRegistered === 1 ? "" : "s"} registered themselves
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[auto_1fr_auto] gap-3 items-end text-xs">
        <label className="flex items-center gap-2 text-slate-200 font-semibold">
          <input id="invite-enabled" type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="w-4 h-4 accent-amber-500" />
          Registration open
        </label>
        <label className="block">
          <span className="block text-slate-400 mb-1">Invitation code</span>
          <div className="flex gap-2">
            <input
              id="invite-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. VIVAH26"
              className="flex-1 min-w-0 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono tracking-widest focus:border-amber-400 focus:outline-none"
            />
            <button type="button" onClick={() => setCode(generateInviteCode())} className="px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-200 flex items-center gap-1" title="Generate a new code">
              <RefreshCw className="w-3.5 h-3.5" /> New
            </button>
          </div>
        </label>
        <button
          type="button"
          onClick={save}
          disabled={saving || !dirty}
          className="py-2 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-600 text-slate-950 font-bold disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>

      {inviteSettings?.enabled && link && (
        <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 text-xs space-y-2">
          <div className="text-slate-400">Invitation link (opens the registration form with the code filled in):</div>
          <div className="font-mono text-cyan-300 break-all" data-testid="invite-link">{link}</div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copy} className="py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1">
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />} Copy invitation message
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="py-1.5 px-3 rounded-lg bg-emerald-950 border border-emerald-700 text-emerald-300 flex items-center gap-1"
            >
              <MessageSquare className="w-3.5 h-3.5" /> Share on WhatsApp
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
