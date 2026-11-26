import React from "react";
import { useWedding } from "../context/WeddingContext";
import { Home, Calendar, CheckCircle2, Compass, Gamepad2 } from "lucide-react";

const navItems = [
  { id: "home", label: "Home", icon: Home, target: "home" },
  { id: "schedule", label: "Schedule", icon: Calendar, target: "ceremonies" },
  { id: "rsvp", label: "RSVP", icon: CheckCircle2, target: "rsvp" },
  { id: "explore", label: "Explore", icon: Compass, target: "explore" },
  { id: "fun-and-joy", label: "Fun", icon: Gamepad2, target: "fun-and-joy" }
];

export const MobileBottomNav = () => {
  const { activeMobileTab, setActiveMobileTab } = useWedding();

  return (
    <nav
      aria-label="Mobile section navigation"
      className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-slate-950/95 backdrop-blur-lg border-t border-slate-800/80 px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl"
    >
      <div className="mx-auto flex max-w-lg items-center justify-around gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeMobileTab === item.id;

          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "location" : undefined}
              onClick={() => {
                setActiveMobileTab(item.id);
                document.getElementById(item.target)?.scrollIntoView({
                  behavior: "smooth",
                  block: "start"
                });
              }}
              className={`flex min-w-0 flex-1 flex-col items-center justify-center rounded-xl px-1 py-1.5 transition-colors ${
                isActive ? "text-amber-300" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="mt-1 truncate text-[10px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
