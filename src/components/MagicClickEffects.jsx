import React, { useEffect, useRef, useState } from "react";

export const MagicClickEffects = () => {
  const [effects, setEffects] = useState([]);
  const nextId = useRef(0);

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

    const handleClick = (event) => {
      if (motionPreference.matches) return;

      let x = event.clientX;
      let y = event.clientY;

      if (event.detail === 0 && event.target instanceof Element) {
        const bounds = event.target.getBoundingClientRect();
        x = bounds.left + bounds.width / 2;
        y = bounds.top + bounds.height / 2;
      }

      const effect = { id: nextId.current++, x, y };
      setEffects((current) => [...current.slice(-7), effect]);
    };

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  return (
    <div className="magic-click-layer" aria-hidden="true">
      {effects.map((effect) => (
        <span
          key={effect.id}
          className="magic-click-effect"
          style={{ left: effect.x, top: effect.y }}
          onAnimationEnd={() =>
            setEffects((current) => current.filter((item) => item.id !== effect.id))
          }
        />
      ))}
    </div>
  );
};
