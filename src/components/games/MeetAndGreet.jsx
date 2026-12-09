import React, { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import confetti from "canvas-confetti";
import { Camera, QrCode, RefreshCw, ScanLine, X } from "lucide-react";
import { useWedding } from "../../context/WeddingContext";
import { meetLink, meetResultMessage, parseMeetCode, OPEN_MEET_EVENT } from "../../services/meet";
import { track } from "../../services/telemetry";


const PENDING_KEY = "wedding-pending-meet";

/** Reads ?meet=CODE from the address (a phone camera opened a guest's QR) and keeps it until claimed. */
const takeMeetFromUrl = () => {
  try {
    const url = new URL(window.location.href);
    const code = parseMeetCode(url.searchParams.get("meet"));
    if (url.searchParams.has("meet")) {
      url.searchParams.delete("meet");
      window.history.replaceState(window.history.state, "", url.toString());
    }
    if (code) sessionStorage.setItem(PENDING_KEY, code);
    return code || sessionStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
};

// Capture the code straight away, before the login screen, so it survives signing in.
if (typeof window !== "undefined") takeMeetFromUrl();

// Camera scanner: decodes frames with jsQR until a meet code turns up.
const Scanner = ({ onCode }) => {
  const videoRef = useRef(null);
  const [error, setError] = useState("");
  const [typed, setTyped] = useState("");

  useEffect(() => {
    let stream = null;
    let frame = 0;
    let stopped = false;
    let last = 0;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no-camera");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped) return;
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play().catch(() => {});
        const { default: jsQR } = await import("jsqr");
        const tick = (time) => {
          if (stopped) return;
          frame = requestAnimationFrame(tick);
          if (time - last < 180 || video.readyState < 2 || !video.videoWidth) return;
          last = time;
          const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const found = jsQR(image.data, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" });
          const code = found?.data ? parseMeetCode(found.data) : null;
          if (code) {
            stopped = true;
            onCode(code);
          }
        };
        frame = requestAnimationFrame(tick);
      } catch {
        if (!stopped) setError("The camera isn't available. Allow camera access, or type the code printed under the guest's QR.");
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode]);

  const typedCode = parseMeetCode(typed);
  return (
    <div className="space-y-3">
      {error ? (
        <p role="alert" className="p-3 rounded-xl bg-amber-950/50 border border-amber-700/50 text-amber-200 text-xs">{error}</p>
      ) : (
        <div className="relative rounded-2xl overflow-hidden bg-black aspect-square">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" aria-label="Camera view for scanning a QR code" />
          <div className="absolute inset-8 border-2 border-[#D4AF37] rounded-2xl pointer-events-none shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
          <ScanLine className="absolute top-3 left-1/2 -translate-x-1/2 w-6 h-6 text-[#D4AF37] animate-pulse" />
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (typedCode) onCode(typedCode);
        }}
      >
        <input
          type="text"
          aria-label="Or type a guest's code"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Or type the code, e.g. K7MQ2XA9PB"
          className="flex-1 min-w-0 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono uppercase text-xs focus:border-amber-400 focus:outline-none"
        />
        <button type="submit" disabled={!typedCode} className="py-2 px-4 rounded-xl bg-slate-800 text-amber-200 text-xs font-bold disabled:opacity-40">
          Check
        </button>
      </form>
    </div>
  );
};

const MyQr = () => {
  const { getMyMeetCode, currentUser, registeredUser } = useWedding();
  const [code, setCode] = useState("");
  const [image, setImage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const mine = await getMyMeetCode();
      setCode(mine);
      setImage(await QRCode.toDataURL(meetLink(window.location.origin, mine), { width: 520, margin: 2, color: { dark: "#071526", light: "#ffffff" } }));
    } catch {
      setError("Your QR code couldn't be loaded. Check your connection and try again.");
    }
  }, [getMyMeetCode]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="text-center space-y-3">
      <p className="text-xs text-slate-300">Let other guests scan this. Each new person who scans it earns points.</p>
      <div className="mx-auto w-64 max-w-full aspect-square rounded-2xl bg-white p-2 flex items-center justify-center" data-testid="my-meet-qr">
        {image ? (
          <img src={image} alt={`QR code for ${currentUser?.name || "you"}`} className="w-full h-full" />
        ) : error ? (
          <button type="button" onClick={load} className="text-slate-700 text-xs flex items-center gap-1"><RefreshCw className="w-3.5 h-3.5" /> Retry</button>
        ) : (
          <RefreshCw className="w-6 h-6 text-slate-400 animate-spin" aria-label="Loading your QR code" />
        )}
      </div>
      <p className="font-playfair text-lg font-bold text-white">{currentUser?.name}</p>
      {code && <p className="font-mono text-amber-300 tracking-[0.25em] text-sm" data-testid="my-meet-code">{code}</p>}
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
      <p className="text-[11px] text-slate-400">People you've met: {registeredUser?.meets || 0}</p>
    </div>
  );
};

/** Meet & Greet window plus the handler for QR links opened with the phone camera. */
export const MeetAndGreetHost = () => {
  const { claimMeet, registeredUser, isAdmin, isGameMaster, currentUser } = useWedding();
  const [tab, setTab] = useState(null); // null = closed, "qr", "scan", "result"
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const canPlay = Boolean(currentUser) && !isAdmin && !isGameMaster;

  const claim = useCallback(
    async (code) => {
      setTab("result");
      setChecking(true);
      setResult(null);
      try {
        const res = await claimMeet(code);
        setResult(res);
        track("meet_scan", { status: res?.status });
        if (res?.status === "awarded") confetti({ particleCount: 80, spread: 75, origin: { y: 0.55 }, zIndex: 9999 });
      } catch {
        setResult({ status: "error" });
      } finally {
        setChecking(false);
        try {
          sessionStorage.removeItem(PENDING_KEY);
        } catch {
          /* ignore */
        }
      }
    },
    [claimMeet]
  );

  useEffect(() => {
    const onOpen = (e) => setTab(e.detail === "scan" ? "scan" : "qr");
    window.addEventListener(OPEN_MEET_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_MEET_EVENT, onOpen);
  }, []);

  // A guest's QR opened with the phone's own camera lands here as ?meet=CODE.
  const pendingHandled = useRef(false);
  useEffect(() => {
    if (pendingHandled.current || !currentUser) return;
    pendingHandled.current = true;
    const code = takeMeetFromUrl();
    if (code && canPlay) claim(code);
  }, [currentUser, canPlay, claim]);

  if (!tab) return null;
  const message = result ? meetResultMessage(result) : null;
  const close = () => setTab(null);

  return (
    <div className="veil-in fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Meet and Greet">
      <div className="w-full max-w-sm max-h-[92vh] overflow-y-auto bg-slate-900 border border-[#D4AF37]/50 rounded-3xl p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-playfair text-xl font-bold text-white">Meet &amp; Greet</h3>
          <button type="button" aria-label="Close" onClick={close} className="p-2 rounded-full bg-slate-800 text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        {canPlay && (
          <p className="text-[11px] text-slate-400">
            Your points: <span className="font-mono text-amber-300 font-bold">{registeredUser?.score || 0}</span>
          </p>
        )}

        {!canPlay ? (
          <p className="text-xs text-slate-300">Meet &amp; Greet is for guests. Admins and game masters don't collect points.</p>
        ) : tab === "result" ? (
          <div className="text-center space-y-3 py-2" role="status" data-testid="meet-result">
            {checking || !message ? (
              <p className="text-slate-300 text-sm flex items-center justify-center gap-2"><RefreshCw className="w-4 h-4 animate-spin" /> Checking…</p>
            ) : (
              <>
                <div className="text-4xl">{message.tone === "success" ? "🎉" : message.tone === "info" ? "🤝" : "⚠️"}</div>
                <p className="font-playfair text-xl font-bold text-white">{message.title}</p>
                <p className={`text-sm ${message.tone === "success" ? "text-emerald-300" : message.tone === "error" ? "text-red-300" : "text-amber-200"}`}>{message.body}</p>
              </>
            )}
            <button type="button" onClick={() => setTab("scan")} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-600 text-slate-950 font-bold text-sm">
              Scan another guest
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-950 border border-slate-800" role="tablist">
              {[
                ["qr", "My QR code", QrCode],
                ["scan", "Scan a guest", Camera]
              ].map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${tab === key ? "bg-[#D4AF37] text-slate-950" : "text-slate-300"}`}
                >
                  <Icon className="w-3.5 h-3.5" /> {label}
                </button>
              ))}
            </div>
            {tab === "qr" ? <MyQr /> : <Scanner onCode={claim} />}
          </>
        )}
      </div>
    </div>
  );
};
