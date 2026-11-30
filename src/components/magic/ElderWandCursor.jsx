import { useEffect } from "react";

/**
 * Elder Wand cursor.
 * The wand itself is a CSS cursor image (zero JS lag, hotspot on the wand tip,
 * native click targets untouched). A small canvas draws a fading sparkle trail.
 * Only enabled for fine, hovering pointers; touch devices keep their defaults.
 * With reduced motion the wand stays but the trail is disabled.
 * If anything fails the page silently falls back to the normal cursor.
 */
const MAX_PARTICLES = 42;

export const ElderWandCursor = () => {
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const root = document.documentElement;

    let canvas = null;
    let ctx = null;
    let frame = 0;
    let particles = [];
    let lastSpawn = 0;
    let dpr = 1;

    const resize = () => {
      if (!canvas) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      frame = 0;
      if (!ctx) return;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const now = performance.now();
      particles = particles.filter((p) => now - p.born < p.life);
      for (const p of particles) {
        const t = (now - p.born) / p.life;
        const x = p.x + p.vx * t * 24;
        const y = p.y + p.vy * t * 24 + t * t * 10;
        const alpha = (1 - t) * 0.9;
        const size = p.size * (1 - t * 0.6);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        // four-point star
        ctx.moveTo(x, y - size * 2);
        ctx.quadraticCurveTo(x, y, x + size * 2, y);
        ctx.quadraticCurveTo(x, y, x, y + size * 2);
        ctx.quadraticCurveTo(x, y, x - size * 2, y);
        ctx.quadraticCurveTo(x, y, x, y - size * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (particles.length) frame = requestAnimationFrame(draw);
    };

    const onMove = (event) => {
      if (event.pointerType !== "mouse") return;
      const now = performance.now();
      if (now - lastSpawn < 28) return; // ~35 spawns/s max
      lastSpawn = now;
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push({
        x: event.clientX + 1,
        y: event.clientY + 1,
        vx: (Math.random() - 0.5) * 0.8,
        vy: Math.random() * 0.6 + 0.1,
        size: Math.random() * 1.4 + 0.9,
        life: 520 + Math.random() * 360,
        born: now,
        color: Math.random() > 0.3 ? "#fde68a" : "#e0f2fe"
      });
      if (!frame) frame = requestAnimationFrame(draw);
    };

    const enableTrail = () => {
      if (canvas || reducedMotion.matches) return;
      canvas = document.createElement("canvas");
      canvas.className = "wand-trail";
      canvas.setAttribute("aria-hidden", "true");
      ctx = canvas.getContext("2d");
      if (!ctx) {
        canvas = null;
        return;
      }
      document.body.appendChild(canvas);
      resize();
      window.addEventListener("resize", resize);
      window.addEventListener("pointermove", onMove, { passive: true });
    };

    const disableTrail = () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      particles = [];
      canvas?.remove();
      canvas = null;
      ctx = null;
    };

    const apply = () => {
      try {
        if (finePointer.matches) {
          root.classList.add("wand-cursor");
          enableTrail();
          if (reducedMotion.matches) disableTrail();
        } else {
          root.classList.remove("wand-cursor");
          disableTrail();
        }
      } catch {
        root.classList.remove("wand-cursor");
        disableTrail();
      }
    };

    apply();
    finePointer.addEventListener?.("change", apply);
    reducedMotion.addEventListener?.("change", apply);
    return () => {
      finePointer.removeEventListener?.("change", apply);
      reducedMotion.removeEventListener?.("change", apply);
      root.classList.remove("wand-cursor");
      disableTrail();
    };
  }, []);

  return null;
};
