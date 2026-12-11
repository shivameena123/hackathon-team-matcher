import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { EffectsContext, useEffects } from "./EffectsContext";
import { useReveal } from "./useReveal";

const EFFECTS_KEY = "hackmatch-effects-enabled";
const THEME_KEY = "hackmatch-theme";

function readSetting(key, fallback) {
  try { return window.localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}

function writeSetting(key, value) {
  try { window.localStorage.setItem(key, value); } catch { /* Storage is optional. */ }
}

export function EffectsProvider({ children }) {
  const location = useLocation();
  const [enabled, setEnabledState] = useState(() => readSetting(EFFECTS_KEY, "on") !== "off");
  const [hasExplicitEffectsChoice, setHasExplicitEffectsChoice] = useState(() => readSetting(EFFECTS_KEY, null) !== null);
  const [theme, setTheme] = useState(() => {
    const saved = readSetting(THEME_KEY, "auto");
    return ["auto", "light", "dark"].includes(saved) ? saved : "auto";
  });
  const [reducedMotion, setReducedMotion] = useState(false);
  const lowPower = typeof navigator !== "undefined" && (
    (typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 2)
    || navigator.connection?.saveData === true
  );
  const effectsOn = enabled && (hasExplicitEffectsChoice || (!lowPower && !reducedMotion));

  const setEnabled = useCallback((value) => {
    setEnabledState(value);
    setHasExplicitEffectsChoice(true);
    writeSetting(EFFECTS_KEY, value ? "on" : "off");
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("hackmatch-effects-enabled", effectsOn);
    return () => root.classList.remove("hackmatch-effects-enabled");
  }, [effectsOn]);

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!media) return undefined;
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
    writeSetting(THEME_KEY, theme);
  }, [theme]);

  useReveal(effectsOn, location.key);

  const value = useMemo(() => ({ effectsOn, enabled, setEnabled, theme, setTheme, lowPower, reducedMotion }), [effectsOn, enabled, setEnabled, theme, setTheme, lowPower, reducedMotion]);
  return <EffectsContext.Provider value={value}>{children}</EffectsContext.Provider>;
}

export function EffectsSwitch({ compact = false }) {
  const { effectsOn, setEnabled, lowPower, reducedMotion } = useEffects();
  const helpId = useId();
  const unavailable = lowPower || reducedMotion;
  const limitedReason = reducedMotion ? "Visual effects are limited because reduced motion is enabled." : lowPower ? "Visual effects are limited on this low-power device." : "";
  return <div className={`effects-switch-wrap${compact ? " compact" : ""}`}>
    <button
      type="button"
      className={`effects-switch${compact ? " compact" : ""}`}
      role="switch"
      aria-checked={effectsOn}
      aria-label="Manga and anime effects"
      aria-describedby={unavailable && !effectsOn ? helpId : undefined}
      title={unavailable && !effectsOn ? limitedReason : undefined}
      onClick={() => setEnabled(!effectsOn)}
    ><span>Effects: {effectsOn ? "On" : "Off"}</span><span className="effects-switch-track" aria-hidden="true"><i /></span></button>
    {unavailable && !effectsOn && <small className="effects-switch-help" id={helpId}>Your device settings limit effects by default. Use this switch to enable them anyway.</small>}
  </div>;
}

export function ThemeSwitch({ compact = false }) {
  const { theme, setTheme } = useEffects();
  return <label className={`theme-switch${compact ? " compact" : ""}`}>
    <span>Theme</span>
    <select aria-label="Theme" value={theme} onChange={(event) => setTheme(event.target.value)}>
      <option value="auto">Auto</option><option value="light">Light</option><option value="dark">Dark</option>
    </select>
  </label>;
}
