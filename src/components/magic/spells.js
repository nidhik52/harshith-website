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

// ---------- Accio ----------
// Pulls a small token (e.g. "+30") along a curved path from `fromEl` into
// `toEl`, then pulses the target like a badge receiving it.
export const accio = (fromEl, toEl, label) => {
  if (!fromEl || !toEl) return;
  const pulse = () => {
    toEl.classList.remove("accio-pulse");
    void toEl.offsetWidth;
    toEl.classList.add("accio-pulse");
  };
  if (prefersReducedMotion()) {
    pulse();
    return;
  }
  const a = fromEl.getBoundingClientRect();
  const b = toEl.getBoundingClientRect();
  const x0 = a.left + a.width / 2;
  const y0 = a.top + a.height / 2;
  const dx = b.left + b.width / 2 - x0;
  const dy = b.top + b.height / 2 - y0;
  const token = document.createElement("span");
  token.className = "accio-token";
  token.textContent = label;
  token.setAttribute("aria-hidden", "true");
  token.style.left = `${x0}px`;
  token.style.top = `${y0}px`;
  const lift = Math.min(-80, dy - 120);
  token.style.offsetPath = `path("M 0 0 Q ${dx * 0.35} ${lift} ${dx} ${dy}")`;
  document.body.appendChild(token);
  const anim = token.animate(
    [
      { offsetDistance: "0%", transform: "scale(1)", opacity: 1 },
      { offsetDistance: "100%", transform: "scale(0.55)", opacity: 0.9 }
    ],
    { duration: 520, easing: "cubic-bezier(0.5, 0, 0.3, 1)", fill: "forwards" }
  );
  anim.onfinish = () => {
    token.remove();
    pulse();
  };
};

// ---------- Floo Network ----------
// Emerald flames sweep up over the viewport and part from the bottom while
// the portal renders underneath. Returns after the wipe.
export const flooWipe = () => {
  if (typeof document === "undefined" || document.querySelector(".floo-layer")) return;
  const layer = document.createElement("div");
  layer.className = prefersReducedMotion() ? "floo-layer floo-reduced" : "floo-layer";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML =
    '<div class="floo-flames"></div>' +
    Array.from({ length: 14 }, (_, i) => `<span class="floo-ember" style="left:${4 + ((i * 37) % 92)}%;animation-delay:${(i % 5) * 50}ms"></span>`).join("");
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 900);
};
