import React, { useMemo, useState } from "react";
import { CalendarDays, Search, Trash2, Users } from "lucide-react";
import { useWedding } from "../../context/WeddingContext";

export const RsvpManager = () => {
  const { rsvps, deleteRsvp } = useWedding();
  const [search, setSearch] = useState("");

  const filteredRsvps = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rsvps;

    return rsvps.filter((rsvp) =>
      [rsvp.name, rsvp.phone, rsvp.side].some((value) =>
        String(value || "").toLowerCase().includes(query)
      )
    );
  }, [rsvps, search]);

  const handleDelete = (rsvp) => {
    if (window.confirm(`Delete the RSVP response from ${rsvp.name}?`)) {
      deleteRsvp(rsvp.id);
    }
  };

  return (
    <section className="space-y-5">
      <header className="rounded-3xl border border-[#D4AF37]/40 bg-slate-900/90 p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              Guest responses
            </p>
            <h2 className="mt-1 font-playfair text-2xl font-bold text-white">RSVP Responses</h2>
            <p className="mt-1 text-xs text-slate-400">
              {rsvps.length} saved {rsvps.length === 1 ? "response" : "responses"}. Records remain until deleted.
            </p>
          </div>
          <label className="relative block w-full sm:max-w-xs">
            <span className="sr-only">Search RSVP responses</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, phone, or side"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </label>
        </div>
      </header>

      {filteredRsvps.length === 0 ? (
        <p className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-center text-sm text-slate-400">
          {rsvps.length ? "No responses match your search." : "No RSVP responses have been submitted yet."}
        </p>
      ) : (
        <ul className="grid gap-3">
          {filteredRsvps.map((rsvp) => (
            <li
              key={rsvp.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate font-semibold text-white">{rsvp.name}</h3>
                  <p className="mt-1 break-all text-xs text-slate-400">
                    {rsvp.phone} <span aria-hidden="true">·</span> {rsvp.side}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(rsvp)}
                  aria-label={`Delete RSVP from ${rsvp.name}`}
                  className="shrink-0 rounded-lg border border-red-900/70 p-2 text-red-300 transition-colors hover:bg-red-950/60"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-cyan-300" />
                  {rsvp.guestsCount} attending
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-amber-300" />
                  {rsvp.events?.length ? rsvp.events.join(", ") : "No events selected"}
                </span>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Submitted {rsvp.submittedAt ? new Date(rsvp.submittedAt).toLocaleString() : "—"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
