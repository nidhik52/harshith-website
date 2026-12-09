import React, { useMemo, useState } from "react";
import { Award, CheckCircle2, Search, Users } from "lucide-react";
import confetti from "canvas-confetti";
import { useWedding } from "../../context/WeddingContext";

const isOnsite = (g) => !(g.questions || []).length;

/**
 * Points awarding for on-site games, shared by game masters and admins.
 * Each player can be scored once per game; team bonuses can be added freely.
 */
export const GameMasterPanel = () => {
  const { players, gameRounds, awardPlayerPoints, awardTeamPoints, totalTeamBrideScore, totalTeamGroomScore } = useWedding();

  const games = useMemo(() => [...gameRounds].sort((a, b) => Number(isOnsite(b)) - Number(isOnsite(a))), [gameRounds]);
  const [gameId, setGameId] = useState(() => games[0]?.id || "");
  const game = games.find((g) => g.id === gameId) || games[0] || null;
  const [points, setPoints] = useState(() => games[0]?.pointsPerWin ?? 25);
  const [search, setSearch] = useState("");
  const [playerId, setPlayerId] = useState("");
  const [teamSide, setTeamSide] = useState("groom");
  const [teamPoints, setTeamPoints] = useState(50);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const flash = (text) => {
    setMessage(text);
    setTimeout(() => setMessage((m) => (m === text ? "" : m)), 4000);
  };

  const chooseGame = (id) => {
    setGameId(id);
    const next = games.find((g) => g.id === id);
    if (next) setPoints(next.pointsPerWin ?? 25);
  };

  const term = search.trim().toLowerCase();
  const list = [...players]
    .filter((p) => !term || String(p.name || "").toLowerCase().includes(term))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const player = players.find((p) => p.id === playerId) || null;
  const played = (p) => Boolean(game && (p.awardedRounds || []).includes(game.id));

  const award = async (event) => {
    event.preventDefault();
    const pts = Math.round(Number(points));
    if (!player || !game || !(pts >= 1 && pts <= 1000)) return;
    if (played(player)) {
      flash(`${player.name} has already played ${game.title}.`);
      return;
    }
    setBusy(true);
    const ok = await awardPlayerPoints(player.id, pts, game.id);
    setBusy(false);
    if (ok) {
      flash(`+${pts} points to ${player.name} for ${game.title}.`);
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
      setPlayerId("");
      setSearch("");
    }
  };

  const awardTeam = async () => {
    const pts = Math.round(Number(teamPoints));
    if (!(pts >= 1 && pts <= 1000)) return;
    await awardTeamPoints(teamSide, pts);
    flash(`+${pts} team points to ${teamSide === "bride" ? "Team Forest (Bride)" : "Team Coastal (Groom)"}.`);
    confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
  };

  const input = "w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white focus:border-amber-400 focus:outline-none";

  return (
    <div className="space-y-5 text-xs" data-testid="game-master-panel">
      {message && (
        <p role="status" className="p-3 rounded-xl bg-emerald-950/90 border border-emerald-500/60 text-emerald-300 font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> {message}
        </p>
      )}

      <form onSubmit={award} className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-3">
        <h3 className="font-playfair text-base font-bold text-white flex items-center gap-2">
          <Users className="w-4 h-4 text-cyan-400" /> Award a player
        </h3>

        <label className="block">
          <span className="block text-slate-300 font-semibold mb-1">Game</span>
          <select aria-label="Game" value={game?.id || ""} onChange={(e) => chooseGame(e.target.value)} className={input}>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title} {isOnsite(g) ? "(on-site)" : "(quiz)"} · {g.pointsPerWin} pts
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="block text-slate-300 font-semibold mb-1">Player</span>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search players"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type a name…"
              className={`${input} pl-8`}
            />
          </div>
        </label>
        <ul className="max-h-56 overflow-y-auto custom-scrollbar rounded-xl border border-slate-800 divide-y divide-slate-800" aria-label="Players">
          {list.length === 0 && <li className="p-3 text-slate-500">No players match.</li>}
          {list.map((p) => {
            const done = played(p);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setPlayerId(p.id)}
                  aria-pressed={p.id === playerId}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left ${
                    p.id === playerId ? "bg-amber-500/20 text-amber-100" : "hover:bg-slate-800/70 text-slate-200"
                  }`}
                >
                  <span className="truncate font-semibold">{p.name}</span>
                  <span className="flex items-center gap-2 flex-shrink-0 font-mono text-[11px]">
                    {done && <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-sans">Played</span>}
                    {p.score || 0} pts
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex gap-2 items-end">
          <label className="block flex-1">
            <span className="block text-slate-300 font-semibold mb-1">Points</span>
            <input type="number" aria-label="Points to award" min="1" max="1000" value={points} onChange={(e) => setPoints(e.target.value)} className={`${input} font-mono`} />
          </label>
          <button
            type="submit"
            disabled={busy || !player || !game || (player && played(player))}
            className="flex-[2] py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 font-bold shadow disabled:opacity-50"
          >
            {player ? (played(player) ? `${player.name} already played` : `Award ${Math.round(Number(points)) || 0} pts to ${player.name}`) : "Pick a player"}
          </button>
        </div>
        <p className="text-[11px] text-slate-500">Each player can be scored once per game.</p>
      </form>

      <div className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-3">
        <h3 className="font-playfair text-base font-bold text-white flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-400" /> Team bonus
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {[
            ["groom", "Team Coastal (Groom)", totalTeamGroomScore],
            ["bride", "Team Forest (Bride)", totalTeamBrideScore]
          ].map(([side, label, total]) => (
            <button
              key={side}
              type="button"
              onClick={() => setTeamSide(side)}
              aria-pressed={teamSide === side}
              className={`p-3 rounded-xl border text-left ${teamSide === side ? "border-amber-400 bg-amber-500/15" : "border-slate-700 bg-slate-950"}`}
            >
              <span className="block font-semibold text-slate-200">{label}</span>
              <span className="font-mono text-white text-base">{total} pts</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input type="number" aria-label="Team points" min="1" max="1000" value={teamPoints} onChange={(e) => setTeamPoints(e.target.value)} className={`${input} font-mono`} />
          <button type="button" onClick={awardTeam} className="flex-shrink-0 py-2 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-bold">
            Add team points
          </button>
        </div>
      </div>
    </div>
  );
};
