// Spell-to-motion helpers. Each spell owns exactly one interaction type:
//   Apparition  – view switches (admin ⇄ portal) via the View Transitions API
//   Aparecium   – scroll reveals (CSS, see useSpellReveal + index.css)
//   Portkey     – overlays zoom out of the element that opened them
//   Leviosa     – card hover (CSS class `leviosa`)
//   Evanesco    – dismissing toasts / deleting items
//   Protego     – blocked actions & validation errors
// Everything degrades to short cross-fades with prefers-reduced-motion.
import { useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

// ---------- Apparition ----------
// Twists the outgoing view into the centre, then snaps the new one out of it.
export const apparate = (update) => {
  const root = document.documentElement;
  const reduced = prefersReducedMotion();
  if (typeof document.startViewTransition !== "function") {
    update();
    // Fallback: animate only the incoming content.
    requestAnimationFrame(() => {
      document.querySelector("main")?.animate?.(
        reduced
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [
              { opacity: 0, transform: "scale(0.86) rotate(-10deg)" },
              { opacity: 1, transform: "none" }
            ],
        { duration: reduced ? 200 : 320, easing: "cubic-bezier(0.2, 0.9, 0.3, 1.15)" }
      );
    });
    return;
  }
  const cls = reduced ? "vt-fade" : "vt-apparate";
  root.classList.add(cls);
  try {
    const transition = document.startViewTransition(() => flushSync(update));
    transition.finished.finally(() => root.classList.remove(cls));
  } catch {
    root.classList.remove(cls);
    update();
  }
};

// ---------- Portkey ----------
// Viewport point the overlay should grow out of: the pointer, or the centre of
// the activated element for keyboard users.
export const portkeyOrigin = (event) => {
  if (event && event.detail > 0 && Number.isFinite(event.clientX)) return { x: event.clientX, y: event.clientY };
  const rect = event?.currentTarget?.getBoundingClientRect?.();
  if (rect) return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
};

// Brief inward "tug" on the clicked element, then runs `open`.
export const portkeyTug = (event, open) => {
  const origin = portkeyOrigin(event);
  const el = event?.currentTarget;
  if (prefersReducedMotion() || !el?.animate) {
    open(origin);
    return;
  }
  el.animate([{ transform: "scale(1)" }, { transform: "scale(0.95)" }, { transform: "scale(1)" }], {
    duration: 160,
    easing: "cubic-bezier(0.3, 0, 0.2, 1)"
  });
  setTimeout(() => open(origin), 90);
};

// Attach to an overlay panel: it zooms out of `origin` (viewport coordinates).
export const usePortkey = (origin) => {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (origin) {
      const rect = el.getBoundingClientRect();
      el.style.transformOrigin = `${origin.x - rect.left}px ${origin.y - rect.top}px`;
    }
    el.classList.remove("portkey-in", "portkey-fade");
    void el.offsetWidth; // restart
    el.classList.add(prefersReducedMotion() ? "portkey-fade" : "portkey-in");
  }, [origin]);
  return ref;
};

// ---------- Protego ----------
export const castProtego = (el) => {
  if (!el) return;
  el.classList.remove("protego");
  void el.offsetWidth;
  el.classList.add("protego");
};

// ---------- Evanesco ----------
// Dissolves an element upward; resolves when the animation is done.
export const evanesco = (el) =>
  new Promise((resolve) => {
    if (!el?.animate) return resolve();
    const reduced = prefersReducedMotion();
    const anim = el.animate(
      reduced
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { opacity: 1, transform: "none", filter: "blur(0)" },
            { opacity: 0, transform: "translateY(-16px) scale(0.98)", filter: "blur(6px)" }
          ],
      { duration: reduced ? 180 : 240, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" }
    );
    anim.onfinish = () => resolve(anim);
    anim.oncancel = () => resolve(anim);
  });
