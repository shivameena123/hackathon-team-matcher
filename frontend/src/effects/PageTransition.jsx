import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useEffects } from "./EffectsContext";
import SpeedLines from "./SpeedLines";

const routeTitles = [
  [/^\/$/, "HACK MATCH!"], [/^\/hackathons(?:\/.*)?$/, "HACKATHONS"], [/^\/dashboard$/, "DASHBOARD"],
  [/^\/teams\/find$/, "FIND A TEAM"], [/^\/teams\/new$/, "CREATE A TEAM"], [/^\/teams\/[^/]+\/find-teammates$/, "FIND TEAMMATES"],
  [/^\/teams\/[^/]+$/, "YOUR TEAM"], [/^\/profile$/, "MY PROFILE"], [/^\/invitations$/, "INVITATIONS"],
  [/^\/login$/, "WELCOME BACK"], [/^\/signup$/, "JOIN HACKMATCH"],
];

function titleFor(pathname) {
  return routeTitles.find(([pattern]) => pattern.test(pathname))?.[1] || "LET'S BUILD";
}

function IntroSplash({ visible, onSkip }) {
  useEffect(() => {
    if (!visible) return undefined;
    const close = (event) => { if (event.type === "keydown" || event.type === "click") onSkip(); };
    document.addEventListener("keydown", close, { once: true });
    const timer = window.setTimeout(onSkip, 1000);
    return () => { document.removeEventListener("keydown", close); window.clearTimeout(timer); };
  }, [visible, onSkip]);

  return visible ? <button type="button" className="manga-intro-splash" aria-label="Skip intro" onClick={onSkip}>
    <span className="impact-frame" aria-hidden="true" />
    <SpeedLines className="intro-speed-lines" />
    <strong>HACK MATCH!</strong>
  </button> : null;
}

export function SuccessMoments() {
  const { effectsOn } = useEffects();
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!effectsOn) return undefined;
    const onMoment = (event) => {
      const content = event.detail === "team-full" ? "TEAM COMPLETE!" : event.detail === "joined" ? "WELCOME TO THE TEAM!" : "TASK COMPLETE!";
      setMessage(content);
      window.setTimeout(() => setMessage(""), 900);
    };
    window.addEventListener("hackmatch:success-moment", onMoment);
    return () => window.removeEventListener("hackmatch:success-moment", onMoment);
  }, [effectsOn]);
  return message ? <div className="success-moment" role="status" aria-live="polite">✦ {message} ✦</div> : null;
}

function PageTransition({ children }) {
  const location = useLocation();
  const { effectsOn } = useEffects();
  const previousPath = useRef(location.pathname);
  const [transition, setTransition] = useState(null);
  const [splashVisible, setSplashVisible] = useState(false);
  const skipSplash = useCallback(() => setSplashVisible(false), []);

  useEffect(() => {
    if (location.pathname !== "/" || !effectsOn) return undefined;
    const timer = window.setTimeout(() => {
      try {
        if (window.sessionStorage.getItem("hackmatch-home-intro-shown")) return;
        window.sessionStorage.setItem("hackmatch-home-intro-shown", "1");
      } catch { /* Showing once per mount is safe when session storage is unavailable. */ }
      setSplashVisible(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [effectsOn, location.pathname]);

  useEffect(() => {
    if (previousPath.current === location.pathname) return undefined;
    previousPath.current = location.pathname;
    if (!effectsOn) return undefined;
    let finish;
    const start = window.setTimeout(() => {
      setTransition({ title: titleFor(location.pathname), key: location.key });
      finish = window.setTimeout(() => setTransition(null), 450);
    }, 0);
    return () => { window.clearTimeout(start); window.clearTimeout(finish); };
  }, [effectsOn, location.key, location.pathname]);

  return <>
    {children}
    {effectsOn && transition && <div className="manga-route-wipe" key={transition.key} aria-hidden="true">
      <div className="wipe-panel wipe-panel-ink" /><div className="wipe-panel wipe-panel-coral" /><div className="wipe-panel wipe-panel-mint" />
      <SpeedLines className="transition-speed-lines" /><strong>{transition.title}</strong>
    </div>}
    <IntroSplash visible={effectsOn && splashVisible} onSkip={skipSplash} />
    <SuccessMoments />
  </>;
}

export default PageTransition;
