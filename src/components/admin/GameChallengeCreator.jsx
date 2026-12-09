import React, { useState } from "react";
import { useWedding } from "../../context/WeddingContext";
import { 
  Sparkles, 
  QrCode, 
  Trophy, 
  PlusCircle, 
  Trash2, 
  Download, 
  ExternalLink,
  Award,
  Users,
  CheckCircle2,
  Share2,
  Pencil
} from "lucide-react";
import { GameEditorModal } from "./GameEditorModal";
import { GameSettingsCard } from "./GameSettingsCard";
import { GameMasterPanel } from "../games/GameMasterPanel";

export const GameChallengeCreator = () => {
  const { 
    gameRounds, 
    addGameRound, 
    updateGameRound,
    deleteGameRound, 
    totalTeamBrideScore,
    totalTeamGroomScore,
    teamBonuses
  } = useWedding();

  // null = closed, "new" = creating, otherwise the game being edited
  const [editingGame, setEditingGame] = useState(null);
  const [selectedQrGame, setSelectedQrGame] = useState(null);


  return (
    <div className="space-y-6">
      
      {/* Top Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-purple-950/40 via-slate-900 to-[#0F4C81]/40 border border-purple-500/40 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs font-semibold uppercase tracking-wider mb-2">
              <QrCode className="w-3.5 h-3.5 text-purple-400" />
              <span>Admin Features 5 & 6 • Game Creator & Points System</span>
            </div>
            <h2 className="font-playfair text-2xl md:text-3xl font-bold text-white">
              Game Creation, QR Code Generator & Points Console
            </h2>
            <p className="text-xs text-slate-300 mt-1 max-w-xl">
              Create interactive wedding challenges and generate scannable venue QR codes. Award live points to guests and entire families in real-time.
            </p>
          </div>

          <button
            onClick={() => setEditingGame("new")}
            className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-600 hover:opacity-95 text-slate-950 font-bold text-xs shadow flex items-center gap-1.5 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Create New Game & QR</span>
          </button>
        </div>

        {/* Live Scoreboard Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
          <div className="p-4 rounded-2xl bg-[#0F4C81]/30 border border-blue-500/50 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-cyan-300">Team Coastal (Groom)</span>
              <div className="font-mono text-3xl font-bold text-white mt-0.5">{totalTeamGroomScore} Pts</div>
              <span className="text-[10px] text-blue-200">Includes {teamBonuses.groom || 0} team bonus points</span>
            </div>
            <span className="text-3xl">🌊</span>
          </div>

          <div className="p-4 rounded-2xl bg-[#2E6F40]/30 border border-emerald-500/50 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-emerald-300">Team Forest (Bride)</span>
              <div className="font-mono text-3xl font-bold text-white mt-0.5">{totalTeamBrideScore} Pts</div>
              <span className="text-[10px] text-emerald-200">Includes {teamBonuses.bride || 0} team bonus points</span>
            </div>
            <span className="text-3xl">🌿</span>
          </div>
        </div>
      </div>

      {/* Point Management Console & Games List Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Live Games List with QR Code display */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-playfair text-lg font-bold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>Configured Games & Challenges ({gameRounds.length})</span>
            </h3>
          </div>

          <div className="space-y-3">
            {gameRounds.map((g) => {
              const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(
                g.qrCodeData || `https://harshithwedsnidhi.com/games/${g.id}`
              )}`;

              return (
                <div
                  key={g.id}
                  className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-purple-500/40 shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-all"
                >
                  <div className="space-y-1 max-w-md">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40">
                        {g.category}
                      </span>
                      <span className="text-[10px] font-mono text-amber-300 font-bold">
                        {(g.questions || []).length ? `${g.pointsPerCorrect ?? 10} pts per correct answer` : `+${g.pointsPerWin} pts per win`}
                      </span>
                    </div>
                    <h4 className="font-playfair text-base font-bold text-white">{g.title}</h4>
                    <div className="text-[10px] text-slate-500">
                      {g.status || "Active"} • {(g.questions || []).length} quiz question{(g.questions || []).length === 1 ? "" : "s"}
                    </div>
                    <p className="text-xs text-slate-400">{g.desc}</p>
                  </div>

                  {/* QR Code and Actions */}
                  <div className="flex items-center gap-3 self-end sm:self-center">
                    <div
                      onClick={() => setSelectedQrGame(g)}
                      className="p-1.5 rounded-xl bg-white cursor-pointer hover:scale-105 transition-transform shadow"
                      title="Click to expand QR Code"
                    >
                      <img src={qrUrl} alt="Game QR" className="w-14 h-14 object-contain" />
                    </div>

                    <div className="flex flex-col gap-1">
                      <button
                        onClick={() => setSelectedQrGame(g)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 flex items-center gap-1"
                        title="View Full QR Code"
                      >
                        <QrCode className="w-3.5 h-3.5 text-purple-400" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingGame(g)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-amber-300 flex items-center gap-1"
                        title="Edit game"
                        aria-label={`Edit ${g.title}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => {
                          if (window.confirm(`Delete challenge ${g.title}?`)) {
                            deleteGameRound(g.id);
                          }
                        }}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-950/60 text-xs text-slate-400 hover:text-red-400"
                        title="Delete Game"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: points console (shared with game masters) and game settings */}
        <div className="lg:col-span-5 space-y-6">
          <GameSettingsCard />
          <GameMasterPanel />
        </div>

      </div>

      {/* Create / edit game */}
      {editingGame && (
        <GameEditorModal
          game={editingGame === "new" ? null : editingGame}
          onClose={() => setEditingGame(null)}
          onSave={(draft) =>
            editingGame === "new" ? addGameRound(draft) : updateGameRound(editingGame.id, draft)
          }
        />
      )}

      {/* Expanded QR Modal */}
      {selectedQrGame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
          <div className="w-full max-w-sm bg-slate-900 border border-[#D4AF37]/50 rounded-3xl p-6 shadow-2xl text-center space-y-4">
            <span className="text-[10px] uppercase font-bold text-amber-400 tracking-wider">
              {selectedQrGame.category}
            </span>
            <h3 className="font-playfair text-xl font-bold text-white">{selectedQrGame.title}</h3>

            <div className="p-4 bg-white rounded-2xl inline-block shadow-lg mx-auto">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(
                  selectedQrGame.qrCodeData || `https://harshithwedsnidhi.com/games/${selectedQrGame.id}`
                )}`}
                alt="Venue QR"
                className="w-48 h-48 object-contain"
              />
            </div>

            <p className="text-xs text-slate-300">
              Display or print this QR code on dining tables and stage boards so guests can scan with their phone cameras to participate.
            </p>

            <button
              onClick={() => setSelectedQrGame(null)}
              className="w-full py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
            >
              Close QR Preview
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
