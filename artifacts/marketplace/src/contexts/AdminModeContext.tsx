import { createContext, useContext, useState, useCallback, type ReactNode } from "react";

export type AdminMode = "buyer" | "seller" | "god";

const STORAGE_KEY = "metalx_admin_mode";

interface AdminModeContextValue {
  mode: AdminMode;
  setMode: (mode: AdminMode) => void;
}

const AdminModeContext = createContext<AdminModeContextValue>({
  mode: "god",
  setMode: () => {},
});

function getInitialMode(): AdminMode {
  const stored = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
  return stored === "buyer" || stored === "seller" || stored === "god" ? stored : "god";
}

export function AdminModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<AdminMode>(getInitialMode);

  const setMode = useCallback((next: AdminMode) => {
    setModeState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
  }, []);

  return <AdminModeContext.Provider value={{ mode, setMode }}>{children}</AdminModeContext.Provider>;
}

export const useAdminMode = () => useContext(AdminModeContext);
