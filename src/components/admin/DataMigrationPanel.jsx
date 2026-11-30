import React, { useMemo, useRef, useState } from "react";
import { useWedding } from "../../context/WeddingContext";
import {
  readLegacyData,
  summarizeLegacyData,
  readMigrationMarker,
  migrateLegacyData,
  seedDefaults,
  clearLegacyData,
  exportLegacyJson,
  parseLegacyJson
} from "../../services/migration";
import { FIREBASE_CONFIG, USE_EMULATORS } from "../../services/firebase";
import { Database, UploadCloud, Download, FileUp, ShieldCheck, AlertTriangle, CheckCircle2, Trash2, RefreshCw } from "lucide-react";

const LABELS = {
  details: "Wedding details",
  events: "Events / ceremonies",
  photos: "Gallery photos",
  players: "Game players",
  gameRounds: "Game rounds",
  teamBonuses: "Team bonus points",
  invitees: "Guest list (invitees)",
  finances: "Finance records",
  users: "Guest logins",
  rsvps: "RSVP responses (preserved, admin-only)"
};

export const DataMigrationPanel = () => {
  const { firebase, currentUser, isSeeded, createAccountRaw, notify } = useWedding();
  const [source, setSource] = useState(() => ({ origin: "browser", data: readLegacyData() }));
  const [marker, setMarker] = useState(() => readMigrationMarker());
  const [overwrite, setOverwrite] = useState(false);
  const [createLogins, setCreateLogins] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const fileInput = useRef(null);

  const summary = useMemo(() => summarizeLegacyData(source.data), [source]);
  const hasData = Boolean(source.data);

  const runMigration = async () => {
    if (!hasData) return;
    if (overwrite && !window.confirm("Overwrite documents that already exist in Firebase with this data?")) return;
    setBusy(true);
    setError("");
    setProgress(0);
    try {
      const outcome = await migrateLegacyData({
        db: firebase.db,
        uid: currentUser.uid,
        legacy: source.data,
        overwrite,
        createAccount: createLogins ? createAccountRaw : null,
        onProgress: setProgress
      });
      setResult(outcome);
      setMarker(readMigrationMarker());
      notify(outcome.verified ? "Migration complete and verified." : "Migration finished with issues – see details.", outcome.verified ? "success" : "error");
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const runSeed = async () => {
    setBusy(true);
    setError("");
    try {
      await seedDefaults(firebase.db, currentUser.uid);
      notify("Default wedding content published.", "success");
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const exportJson = () => {
    const blob = new Blob([exportLegacyJson(source.data)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wedding-portal-local-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importJson = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const data = parseLegacyJson(await file.text());
      setSource({ origin: `file: ${file.name}`, data });
      setResult(null);
      setError("");
    } catch (err) {
      setError(`Could not read ${file.name}: ${err.message}`);
    }
  };

  const clearLocal = () => {
    if (!window.confirm("Remove the old portal data stored in this browser? Firebase data is not affected.")) return;
    clearLegacyData();
    setSource({ origin: "browser", data: readLegacyData() });
    notify("Local browser copy removed.", "success");
  };

  const canClearLocal = source.origin === "browser" && hasData && (result?.verified || marker?.verified);

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-3xl bg-slate-900/90 border border-[#D4AF37]/30 shadow-xl space-y-3">
        <h3 className="font-playfair text-xl font-bold text-white flex items-center gap-2">
          <Database className="w-5 h-5 text-amber-300" /> Shared Database Status
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-slate-400">Firebase project</div>
            <div className="text-white font-mono mt-1">{FIREBASE_CONFIG.projectId}{USE_EMULATORS ? " (emulator)" : ""}</div>
          </div>
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-slate-400">Content published</div>
            <div className={`mt-1 font-semibold ${isSeeded ? "text-emerald-300" : "text-amber-300"}`}>
              {isSeeded ? "Yes – guests see the shared data" : "Not yet – guests see bundled defaults"}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-slate-400">Last migration from this browser</div>
            <div className="text-white mt-1">
              {marker ? `${new Date(marker.ranAt).toLocaleString()} • ${marker.verified ? "verified" : "incomplete"}` : "Never"}
            </div>
          </div>
        </div>
        {!isSeeded && !hasData && (
          <button
            type="button"
            onClick={runSeed}
            disabled={busy}
            className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-600 text-slate-950 font-bold text-xs flex items-center gap-2 disabled:opacity-60"
          >
            <UploadCloud className="w-4 h-4" /> Publish default wedding content
          </button>
        )}
      </div>

      <div className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-playfair text-lg font-bold text-white">Migrate old browser data</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              The previous portal kept everything in this browser only. Migration copies it into Firebase so every guest
              sees the same data. Documents that already exist in Firebase are kept unless you choose to overwrite them,
              and the local copy is never removed automatically.
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => fileInput.current?.click()} className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1.5">
              <FileUp className="w-4 h-4" /> Import JSON
            </button>
            <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" onChange={importJson} />
            {hasData && (
              <button type="button" onClick={exportJson} className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1.5">
                <Download className="w-4 h-4" /> Export JSON
              </button>
            )}
          </div>
        </div>

        {!hasData ? (
          <p className="text-xs text-slate-400 p-3 rounded-xl bg-slate-950 border border-slate-800">
            No old portal data was found in this browser. If the old data lives in another browser or on another website
            address, open the portal there, use <strong>Export JSON</strong>, and import the file here.
          </p>
        ) : (
          <>
            <div className="text-[11px] text-slate-400">Source: {source.origin}</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
              {Object.entries(summary).map(([name, count]) => (
                <div key={name} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400 text-[10px]">{LABELS[name] || name}</div>
                  <div className="text-white font-bold text-base">{count}</div>
                </div>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-3 text-xs text-slate-300">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={createLogins} onChange={(e) => setCreateLogins(e.target.checked)} />
                Create Firebase logins for old guest accounts (same usernames &amp; passwords)
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />
                Overwrite documents that already exist in Firebase
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={runMigration}
                disabled={busy}
                className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#0F4C81] to-[#2E6F40] border border-[#D4AF37]/60 text-white font-bold text-xs flex items-center gap-2 disabled:opacity-60"
              >
                {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
                {busy ? `Migrating… ${Math.round(progress * 100)}%` : marker ? "Run migration again (safe)" : "Migrate to Firebase"}
              </button>
              {canClearLocal && (
                <button type="button" onClick={clearLocal} className="py-2.5 px-4 rounded-xl bg-red-950/60 border border-red-800/60 text-red-200 text-xs flex items-center gap-2">
                  <Trash2 className="w-4 h-4" /> Remove verified local copy
                </button>
              )}
            </div>
          </>
        )}

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-950/60 border border-red-700/60 text-red-200 text-xs flex gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" /> {error}
          </div>
        )}

        {result && (
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs space-y-2" data-testid="migration-result">
            <div className={`font-bold flex items-center gap-2 ${result.verified ? "text-emerald-300" : "text-amber-300"}`}>
              {result.verified ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              {result.verified ? "All records verified in Firebase." : `${result.missingCount} record(s) are missing – you can safely run the migration again.`}
            </div>
            <table className="w-full text-left">
              <thead className="text-slate-400">
                <tr><th className="py-1">Collection</th><th>Written</th><th>Kept existing</th><th>Failed</th></tr>
              </thead>
              <tbody>
                {Object.entries(result.stats).map(([name, s]) => (
                  <tr key={name} className="border-t border-slate-800 text-slate-200">
                    <td className="py-1">{name}</td><td>{s.written}</td><td>{s.skipped}</td><td className={s.failed ? "text-red-300" : ""}>{s.failed}</td>
                  </tr>
                ))}
                {createLogins && (
                  <tr className="border-t border-slate-800 text-slate-200">
                    <td className="py-1">guest logins</td><td>{result.accounts.created}</td><td>{result.accounts.skipped}</td><td className={result.accounts.failed ? "text-red-300" : ""}>{result.accounts.failed}</td>
                  </tr>
                )}
              </tbody>
            </table>
            {result.accountErrors?.length > 0 && (
              <ul className="text-red-300 list-disc pl-5">{result.accountErrors.slice(0, 5).map((e) => <li key={e}>{e}</li>)}</ul>
            )}
          </div>
        )}
      </div>

      <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-400 flex gap-2">
        <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
        Old RSVP responses are preserved in Firebase (visible only to administrators in the Firebase console); the RSVP
        feature itself has been removed from the portal.
      </div>
    </div>
  );
};
