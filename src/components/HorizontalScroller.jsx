import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const INTERACTIVE = "a, button, input, select, textarea, label, [data-no-drag]";

/**
 * Horizontal card rail used by Events, Visual Memories, Royal Pangath and
 * Sacred Rituals. Native touch/trackpad/shift+wheel scrolling, arrow buttons
 * that disable at the ends, keyboard arrows, and click-and-drag for mice.
 */
export const HorizontalScroller = ({ label, children, className = "", trackClassName = "", controls = true }) => {
  const trackRef = useRef(null);
  const drag = useRef({ active: false, moved: false, startX: 0, startScroll: 0, pointerId: null });
  const [edges, setEdges] = useState({ start: true, end: true });

  const updateEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdges((prev) => {
      const next = { start: el.scrollLeft <= 4, end: el.scrollLeft >= max - 4 };
      return prev.start === next.start && prev.end === next.end ? prev : next;
    });
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return undefined;
    updateEdges();
    el.addEventListener("scroll", updateEdges, { passive: true });
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateEdges) : null;
    observer?.observe(el);
    Array.from(el.children).forEach((child) => observer?.observe(child));
    window.addEventListener("resize", updateEdges);
    return () => {
      el.removeEventListener("scroll", updateEdges);
      observer?.disconnect();
      window.removeEventListener("resize", updateEdges);
    };
  }, [updateEdges, children]);

  const scrollByPage = (direction) => {
    const el = trackRef.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * Math.max(240, el.clientWidth * 0.85), behavior: reduce ? "auto" : "smooth" });
  };

  const onKeyDown = (event) => {
    if (event.target !== trackRef.current) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      scrollByPage(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      scrollByPage(-1);
    }
  };

  // Mouse drag-to-scroll (touch and pen keep native scrolling).
  const onPointerDown = (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    if (event.target.closest(INTERACTIVE)) return;
    const el = trackRef.current;
    drag.current = { active: true, moved: false, startX: event.clientX, startScroll: el.scrollLeft, pointerId: event.pointerId };
  };

  const onPointerMove = (event) => {
    const state = drag.current;
    if (!state.active) return;
    const dx = event.clientX - state.startX;
    if (!state.moved && Math.abs(dx) > 6) {
      state.moved = true;
      trackRef.current.setPointerCapture?.(state.pointerId);
      trackRef.current.classList.add("is-dragging");
    }
    if (state.moved) trackRef.current.scrollLeft = state.startScroll - dx;
  };

  const endDrag = () => {
    const state = drag.current;
    if (!state.active) return;
    state.active = false;
    trackRef.current?.classList.remove("is-dragging");
    if (state.moved) {
      // Swallow the click that follows a drag so cards don't open accidentally.
      const swallow = (e) => {
        e.stopPropagation();
        e.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
    }
  };

  const scrollable = !(edges.start && edges.end);

  return (
    <div className={`hscroll relative ${className}`} data-can-scroll-start={!edges.start} data-can-scroll-end={!edges.end}>
      {controls && scrollable && (
        <div className="hidden md:flex items-center justify-end mb-3 gap-2">
          <button
            type="button"
            onClick={() => scrollByPage(-1)}
            disabled={edges.start}
            className="p-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-[#D4AF37]/40 text-amber-200 hover:text-white transition-all shadow-md active:scale-95 disabled:opacity-35 disabled:cursor-default"
            aria-label={`Scroll ${label} left`}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => scrollByPage(1)}
            disabled={edges.end}
            className="p-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-[#D4AF37]/40 text-amber-200 hover:text-white transition-all shadow-md active:scale-95 disabled:opacity-35 disabled:cursor-default"
            aria-label={`Scroll ${label} right`}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}
      <div
        ref={trackRef}
        role="region"
        aria-label={label}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        className={`hscroll-track flex gap-5 overflow-x-auto overscroll-x-contain snap-x snap-proximity pt-4 pb-6 px-1 custom-scrollbar focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 rounded-2xl ${trackClassName}`}
      >
        {children}
      </div>
    </div>
  );
};
