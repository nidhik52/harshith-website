import { useEffect } from "react";
import { prefersReducedMotion } from "./spells";

/**
 * Aparecium – sections fade up as they enter the viewport while their heading
 * and gold divider soak in like ink on parchment (organic radial mask, CSS).
 * Content is only hidden once JS has opted in, so nothing is lost if this
 * fails; reduced-motion users get a short opacity cross-fade instead.
 */
export const useSpellReveal = (deps = []) => {
  useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) return undefined;
    const root = document.documentElement;
    root.classList.add("reveal-ready");
    root.classList.toggle("reveal-reduced", prefersReducedMotion());
    const targets = Array.from(document.querySelectorAll("main section, main [data-reveal]")).filter(
      (el) => !el.classList.contains("is-revealed")
    );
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
