import React, { useEffect, useState } from "react";

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * A brief "Lumos" veil – a golden radial glow with a ring of sparks –
 * played whenever `spellKey` changes (sign-in, admin ⇄ guest view).
 * Purely decorative: pointer-events none, removed after the animation.
 */
export const SpellTransition = ({ spellKey }) => {
  const [active, setActive] = useState(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    // Play on mount too (e.g. right after sign-in), then on every change.
    setActive(`${spellKey}-${Date.now()}`);
  }, [spellKey]);

  if (!active) return null;
  return (
    <div key={active} className="spell-veil" aria-hidden="true" onAnimationEnd={(e) => e.target === e.currentTarget && setActive(null)}>
      <div className="spell-veil-ring" />
      {Array.from({ length: 10 }).map((_, i) => (
        <span key={i} className="spell-spark" style={{ "--a": `${i * 36}deg`, "--d": `${(i % 3) * 60}ms` }} />
      ))}
    </div>
  );
};

/**
 * Reveals sections with a soft "unveiling" (fade, lift, de-blur) as they enter
 * the viewport. Content is only hidden once JS has opted in, so nothing is
 * lost if this fails; reduced-motion users see content immediately.
 */
export const useSpellReveal = (deps = []) => {
  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion() || !("IntersectionObserver" in window)) return undefined;
    const root = document.documentElement;
    root.classList.add("reveal-ready");
    const targets = Array.from(document.querySelectorAll("main section, main [data-reveal]"));
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.06 }
    );
    targets.forEach((el) => {
      el.classList.add("spell-reveal");
      observer.observe(el);
    });
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
};
