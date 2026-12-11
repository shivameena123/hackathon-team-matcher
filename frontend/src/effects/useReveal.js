import { useEffect } from "react";

const REVEAL_SELECTOR = "[data-reveal], .feature-card, .team-option-card, .hackathon-card, .invitation-card, .dashboard-card";

export function useReveal(enabled, routeKey) {
  useEffect(() => {
    const root = document.documentElement;
    if (!enabled || !("IntersectionObserver" in window)) {
      root.classList.remove("effects-reveal-ready");
      document.querySelectorAll("[data-reveal-state]").forEach((node) => node.removeAttribute("data-reveal-state"));
      return undefined;
    }

    const nodes = [...document.querySelectorAll(REVEAL_SELECTOR)];
    if (!nodes.length) return undefined;
    root.classList.add("effects-reveal-ready");
    nodes.forEach((node, index) => {
      node.dataset.revealState = "waiting";
      node.style.setProperty("--reveal-delay", `${Math.min(index % 5, 4) * 45}ms`);
    });
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.dataset.revealState = "shown";
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    nodes.forEach((node) => observer.observe(node));
    return () => {
      observer.disconnect();
      nodes.forEach((node) => {
        node.removeAttribute("data-reveal-state");
        node.style.removeProperty("--reveal-delay");
      });
    };
  }, [enabled, routeKey]);
}
