import React, { useState } from "react";
import { QrCode } from "lucide-react";
import { useWedding } from "../../context/WeddingContext";

/** Admin: points a guest earns for each new person whose QR code they scan. */
export const GameSettingsCard = () => {
  const { gameSettings, saveGameSettings } = useWedding();
  const [meetPoints, setMeetPoints] = useState(gameSettings.meetPoints);
  const valid = Number(meetPoints) >= 1 && Number(meetPoints) <= 100;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) saveGameSettings({ meetPoints: Math.round(Number(meetPoints)) });
      }}
      className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-3 text-xs"
    >
      <h3 className="font-playfair text-base font-bold text-white flex items-center gap-2">
        <QrCode className="w-4 h-4 text-amber-400" /> Meet &amp; Greet QR points
      </h3>
      <p className="text-slate-400">Points a guest earns the first time they scan another guest’s QR code (once per person).</p>
      <div className="flex gap-2">
        <input
          id="meet-points"
          type="number"
          aria-label="Points per new person met"
          min="1"
          max="100"
          value={meetPoints}
          onChange={(e) => setMeetPoints(e.target.value)}
          className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono focus:border-amber-400 focus:outline-none"
        />
        <button type="submit" disabled={!valid} className="flex-shrink-0 py-2 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 font-bold disabled:opacity-50">
          Save
        </button>
      </div>
    </form>
  );
};
