import { useEffect, useState } from "react";
import { useEffects } from "./EffectsContext";

function ClickBurst() {
  const { effectsOn } = useEffects();
  const [bursts, setBursts] = useState([]);

  useEffect(() => {
    if (!effectsOn) return undefined;
    let lastBurstAt = 0;
    const onClick = (event) => {
      if (!(event.target instanceof Element) || !event.target.closest("a,button")) return;
      if (event.target.closest("input,textarea,select,[role='dialog'],dialog")) return;
      const now = performance.now();
      if (now - lastBurstAt < 333) return;
      lastBurstAt = now;
      const id = `${now}-${Math.random()}`;
      setBursts((items) => [...items.slice(-2), { id, x: event.clientX, y: event.clientY }]);
      window.setTimeout(() => setBursts((items) => items.filter((item) => item.id !== id)), 300);
    };
    document.addEventListener("click", onClick, { passive: true });
    return () => document.removeEventListener("click", onClick);
  }, [effectsOn]);

  return effectsOn ? <div className="click-burst-layer" aria-hidden="true">{bursts.map((burst) => <span className="click-burst" key={burst.id} style={{ left: burst.x, top: burst.y }}>{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</span>)}</div> : null;
}

export default ClickBurst;
