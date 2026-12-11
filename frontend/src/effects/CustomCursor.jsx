import { useEffect, useRef } from "react";
import { useEffects } from "./EffectsContext";

function CustomCursor() {
  const { effectsOn } = useEffects();
  const cursorRef = useRef(null);
  const pointsRef = useRef([]);
  const frameRef = useRef(0);

  useEffect(() => {
    const root = document.documentElement;
    if (!effectsOn || !window.matchMedia?.("(pointer: fine)")?.matches) {
      root.classList.remove("effects-cursor-active");
      return undefined;
    }
    root.classList.add("effects-cursor-active");
    let current = { x: -100, y: -100 };
    let target = current;
    let active = true;
    const update = () => {
      if (!active) return;
      current = { x: current.x + (target.x - current.x) * 0.35, y: current.y + (target.y - current.y) * 0.35 };
      const points = pointsRef.current;
      points.unshift({ ...current });
      if (points.length > 6) points.pop();
      const node = cursorRef.current;
      if (node) {
        node.style.transform = `translate3d(${current.x}px,${current.y}px,0)`;
        node.dataset.hovering = String(Boolean(target.hovering));
        node.dataset.pressed = String(Boolean(target.pressed));
        node.dataset.hidden = String(Boolean(target.hidden));
        node.querySelectorAll("i").forEach((dot, index) => {
          const point = points[index + 1] || current;
          dot.style.transform = `translate3d(${point.x - current.x}px,${point.y - current.y}px,0) scale(${1 - index * 0.12})`;
          dot.style.opacity = String(Math.max(0, 0.45 - index * 0.07));
        });
      }
      frameRef.current = window.requestAnimationFrame(update);
    };
    const move = (event) => {
      const blocked = event.target instanceof Element && Boolean(event.target.closest("input,textarea,select,[role='dialog'],dialog,[data-no-custom-cursor]"));
      const actionable = event.target instanceof Element && Boolean(event.target.closest("a,button,[role='button']"));
      target = { x: event.clientX, y: event.clientY, hidden: blocked, hovering: actionable && !blocked, pressed: target.pressed };
    };
    const press = () => { target = { ...target, pressed: true }; };
    const release = () => { target = { ...target, pressed: false }; };
    const blur = () => { target = { ...target, hidden: true }; };
    const focus = () => { target = { ...target, hidden: false }; };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerdown", press, { passive: true });
    document.addEventListener("pointerup", release, { passive: true });
    window.addEventListener("blur", blur, { passive: true });
    window.addEventListener("focus", focus, { passive: true });
    frameRef.current = window.requestAnimationFrame(update);
    return () => {
      active = false;
      window.cancelAnimationFrame(frameRef.current);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("pointerup", release);
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", focus);
      root.classList.remove("effects-cursor-active");
    };
  }, [effectsOn]);

  return <div className="manga-cursor" ref={cursorRef} aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}<b /></div>;
}

export default CustomCursor;
