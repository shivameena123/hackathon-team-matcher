import { createContext, useContext } from "react";

export const EffectsContext = createContext({ effectsOn: false, setEffectsOn: () => {}, theme: "auto", setTheme: () => {} });
export const useEffects = () => useContext(EffectsContext);
