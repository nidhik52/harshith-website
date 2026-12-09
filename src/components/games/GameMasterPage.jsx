import React from "react";
import { LogOut, Trophy } from "lucide-react";
import { useWedding } from "../../context/WeddingContext";
import { GameMasterPanel } from "./GameMasterPanel";

/** Everything a game master sees: the points console, nothing else. */
export const GameMasterPage = () => {
  const { currentUser, logout, weddingDetails } = useWedding();
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 py-3 bg-slate-950/95 border-b border-[#D4AF37]/40 backdrop-blur">
        <div className="min-w-0">
          <h1 className="font-playfair text-lg font-bold text-[#D4AF37] flex items-center gap-2">
            <Trophy className="w-5 h-5" /> Game Master
          </h1>
          <p className="text-[11px] text-slate-400 truncate">
            {weddingDetails.couple} · signed in as {currentUser?.name || currentUser?.username}
          </p>
        </div>
        <button type="button" onClick={logout} className="flex items-center gap-1.5 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200">
          <LogOut className="w-3.5 h-3.5" /> Sign out
        </button>
      </header>
      <main className="max-w-xl mx-auto p-4">
        <GameMasterPanel />
      </main>
    </div>
  );
};
