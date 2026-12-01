import { createContext, useContext, type ReactNode } from "react";
import { sizes, type Mode, type SizeScale } from "../tokens.js";

const ModeContext = createContext<Mode>("carer");

/** Caree mode = big type and 64px targets; carer mode = standard app sizes. Set once at the root. */
export function ModeProvider({ mode, children }: { mode: Mode; children: ReactNode }) {
  return <ModeContext.Provider value={mode}>{children}</ModeContext.Provider>;
}

export function useMode(): Mode {
  return useContext(ModeContext);
}

export function useSizes(): SizeScale {
  return sizes[useMode()];
}
