import React, { useEffect, useState } from "react";
import { X, Share2, Download, Images, RefreshCw, AlertTriangle } from "lucide-react";
import { renderLoginCards, loginSheets, guestsWithOwnPassword } from "../../services/loginCards";
import { makeZip } from "../../services/zip";

/** Creates "How to log in" + login-sheet images for sharing in a WhatsApp group. */
export const LoginCardsModal = ({ users, portalUrl, couple, dateLine, onClose, notify }) => {
  const [cards, setCards] = useState([]);
  const [busy, setBusy] = useState(false);
  const sheets = loginSheets(users).length;
  const guestCount = loginSheets(users).flat().length;
  const ownPassword = guestsWithOwnPassword(users);

  useEffect(() => () => cards.forEach((c) => URL.revokeObjectURL(c.url)), [cards]);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const create = async () => {
    setBusy(true);
    try {
      setCards(await renderLoginCards({ users, portalUrl, couple, dateLine }));
    } catch (error) {
      notify(`The images could not be created: ${error.message}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const files = () => cards.map((c) => new File([c.blob], c.name, { type: "image/png" }));
  const canShare = typeof navigator !== "undefined" && navigator.canShare && cards.length > 0 && navigator.canShare({ files: files() });

  const share = async () => {
    try {
      await navigator.share({ files: files(), title: `${couple} – wedding website logins` });
    } catch (error) {
      if (error?.name !== "AbortError") notify("Sharing didn't work here – use Download instead.", "error");
    }
  };

  const downloadZip = async () => {
    const entries = await Promise.all(cards.map(async (c) => ({ name: c.name, bytes: new Uint8Array(await c.blob.arrayBuffer()) })));
    const url = URL.createObjectURL(new Blob([makeZip(entries)], { type: "application/zip" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `wedding-login-cards-${new Date().toISOString().slice(0, 10)}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div className="veil-in fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="WhatsApp login cards">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-slate-900 border border-[#D4AF37]/50 rounded-3xl p-6 shadow-2xl space-y-4 text-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-playfair text-xl font-bold text-white flex items-center gap-2">
              <Images className="w-5 h-5 text-amber-300" /> Login cards for WhatsApp
            </h3>
            <p className="text-slate-400 mt-1">
              A “How to log in” card with 3 steps, then {sheets} image{sheets === 1 ? "" : "s"} listing the name, username and
              password of {guestCount} guest{guestCount === 1 ? "" : "s"} (12 per image), in the website’s style.
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="p-2 rounded-full bg-slate-800 text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="flex items-start gap-2 p-3 rounded-xl bg-amber-950/40 border border-amber-700/50 text-amber-200">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          Everyone in the group will see every login. That suits a family group; for anyone else, send their own login from
          the list below instead.
        </p>

        {ownPassword.length > 0 && (
          <p className="p-3 rounded-xl bg-slate-800/70 border border-slate-700 text-slate-300" data-testid="own-password-note">
            Not on the images: {ownPassword.map((u) => `${u.name} (${u.username})`).join(", ")}. They signed up themselves with
            the invitation link and chose their own password, which the website never sees, so they already know how to log in.
          </p>
        )}

        {cards.length === 0 ? (
          <button
            type="button"
            onClick={create}
            disabled={busy || guestCount === 0}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-600 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Images className="w-4 h-4" />}
            {busy ? "Creating images…" : guestCount === 0 ? "No guest logins yet" : "Create images"}
          </button>
        ) : (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2" data-testid="login-card-previews">
              {cards.map((c) => (
                <a key={c.name} href={c.url} download={c.name} title={`Download ${c.name}`} className="block rounded-lg overflow-hidden border border-slate-700 hover:border-amber-400">
                  <img src={c.url} alt={c.name} className="w-full h-auto" />
                </a>
              ))}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {canShare && (
                <button type="button" onClick={share} className="py-2 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold flex items-center gap-1.5">
                  <Share2 className="w-4 h-4" /> Share (WhatsApp…)
                </button>
              )}
              <button type="button" onClick={downloadZip} className="py-2 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-600 text-slate-950 font-bold flex items-center gap-1.5">
                <Download className="w-4 h-4" /> Download all (ZIP)
              </button>
            </div>
            <p className="text-slate-500 text-right">Tap an image to download just that one.</p>
          </>
        )}
      </div>
    </div>
  );
};
