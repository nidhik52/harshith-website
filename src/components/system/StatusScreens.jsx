import React from "react";
import { useWedding } from "../../context/WeddingContext";
import { AlertTriangle, CheckCircle2, Info, LogOut, MailCheck, RefreshCw, WifiOff, X } from "lucide-react";

const Shell = ({ children }) => (
  <div className="min-h-screen bg-[#050e18] flex items-center justify-center p-4 relative overflow-hidden">
    <div className="absolute top-0 left-0 w-[420px] h-[420px] bg-[#0F4C81]/25 rounded-full blur-[120px] pointer-events-none" />
    <div className="absolute bottom-0 right-0 w-[420px] h-[420px] bg-[#2E6F40]/25 rounded-full blur-[120px] pointer-events-none" />
    <div className="apparate-arrive relative z-10 w-full max-w-md rounded-3xl border border-amber-500/30 bg-slate-900/90 p-7 text-center shadow-2xl">
      <img src="/wedding-logo.png" alt="" className="w-16 h-16 mx-auto rounded-full border-2 border-[#D4AF37] object-cover mb-4" />
      {children}
    </div>
  </div>
);

export const MagicLoader = ({ label = "Summoning the celebration…" }) => (
  <div className="min-h-screen bg-[#050e18] flex flex-col items-center justify-center gap-5 text-amber-200" role="status" aria-live="polite">
    <div className="magic-loader" aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
    <p className="font-garamond text-lg italic">{label}</p>
  </div>
);

export const NotConfiguredScreen = () => (
  <Shell>
    <h1 className="font-playfair text-2xl font-bold text-white">Portal is being prepared</h1>
    <p className="text-sm text-slate-300 mt-3">
      The wedding portal&apos;s shared database has not been connected yet. Please check back soon.
    </p>
    <p className="text-[11px] text-slate-500 mt-4">Administrators: set the VITE_FIREBASE_* variables and rebuild.</p>
  </Shell>
);

export const AuthProblemScreen = () => {
  const { authStatus, authUser, authError, logout, resendVerification, recheckAuthorization } = useWedding();
  const [busy, setBusy] = React.useState(false);
  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell>
      {authStatus === "needsVerification" && (
        <>
          <MailCheck className="w-8 h-8 text-amber-300 mx-auto" />
          <h1 className="font-playfair text-2xl font-bold text-white mt-2">Verify your e-mail</h1>
          <p className="text-sm text-slate-300 mt-3">
            Administrator access for <strong>{authUser?.email}</strong> needs a verified e-mail address.
            Send the verification link, open it, then continue.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <button type="button" disabled={busy} onClick={() => run(resendVerification)} className="py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-600 text-slate-950 font-bold text-sm disabled:opacity-60">
              Send verification e-mail
            </button>
            <button type="button" disabled={busy} onClick={() => run(recheckAuthorization)} className="py-2.5 rounded-xl bg-slate-800 text-slate-100 text-sm flex items-center justify-center gap-2 disabled:opacity-60">
              <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} /> I&apos;ve verified – continue
            </button>
          </div>
        </>
      )}
      {authStatus === "unauthorized" && (
        <>
          <AlertTriangle className="w-8 h-8 text-amber-300 mx-auto" />
          <h1 className="font-playfair text-2xl font-bold text-white mt-2">Access not granted</h1>
          <p className="text-sm text-slate-300 mt-3">
            This account isn&apos;t on the wedding guest list yet, or its access was removed. Please contact the family for a login.
          </p>
        </>
      )}
      {authStatus === "error" && (
        <>
          <WifiOff className="w-8 h-8 text-amber-300 mx-auto" />
          <h1 className="font-playfair text-2xl font-bold text-white mt-2">We couldn&apos;t reach the portal</h1>
          <p className="text-sm text-slate-300 mt-3">{authError || "Please check your connection."}</p>
          <button type="button" disabled={busy} onClick={() => run(recheckAuthorization)} className="mt-4 py-2.5 px-5 rounded-xl bg-slate-800 text-slate-100 text-sm inline-flex items-center gap-2">
            <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} /> Try again
          </button>
        </>
      )}
      <button type="button" onClick={logout} className="mt-5 text-xs text-slate-400 hover:text-red-300 inline-flex items-center gap-1.5">
        <LogOut className="w-3.5 h-3.5" /> Sign out
      </button>
    </Shell>
  );
};

const ICONS = { success: CheckCircle2, error: AlertTriangle, info: Info };

export const Toaster = () => {
  const { notifications, dismissNotification } = useWedding();
  return (
    <div className="fixed z-[120] bottom-24 md:bottom-6 right-4 left-4 sm:left-auto sm:w-96 flex flex-col pointer-events-none" aria-live="polite">
      {notifications.map((n) => {
        const Icon = ICONS[n.type] || Info;
        return (
          <div key={n.id} className={`toast-slot ${n.leaving ? "is-leaving" : ""}`}>
          <div
            role={n.type === "error" ? "alert" : "status"}
            className={`toast-in mt-2 pointer-events-auto flex items-start gap-2 rounded-2xl border px-4 py-3 text-xs shadow-2xl backdrop-blur-xl ${
              n.type === "error"
                ? "bg-red-950/90 border-red-700/60 text-red-100"
                : n.type === "success"
                ? "bg-emerald-950/90 border-emerald-700/60 text-emerald-100"
                : "bg-slate-900/95 border-amber-500/40 text-slate-100"
            }`}
          >
            <Icon className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span className="flex-1">{n.message}</span>
            <button type="button" aria-label="Dismiss" onClick={() => dismissNotification(n.id)} className="opacity-70 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          </div>
        );
      })}
    </div>
  );
};

export const ConnectionBanner = () => {
  const { isOffline, dataError } = useWedding();
  if (!isOffline && !dataError) return null;
  return (
    <div role="status" className="sticky top-0 z-50 bg-amber-950/95 border-b border-amber-700/60 text-amber-100 text-xs px-4 py-2 text-center">
      {isOffline
        ? "You're offline – showing the last saved version. Changes will sync when you reconnect."
        : `Some content couldn't be loaded: ${dataError}`}
    </div>
  );
};
