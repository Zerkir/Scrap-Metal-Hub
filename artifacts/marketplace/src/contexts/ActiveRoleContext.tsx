import { createContext, useContext, useState, useCallback, type ReactNode } from "react";

export type ActiveRole = "buyer" | "seller";

interface ActiveRoleContextValue {
  activeRole: ActiveRole | null;
  /** Set without navigating — used during initialization. */
  setActiveRole: (role: ActiveRole) => void;
}

// Role is a one-time choice made at onboarding (see users.role in the DB).
// There is deliberately no "switchRole" here — users are permanently locked
// to the terminal they picked; only an admin can move them via
// PATCH /admin/users/:id/role. This context just mirrors the DB role for
// nav/display purposes.
const ActiveRoleContext = createContext<ActiveRoleContextValue>({
  activeRole: null,
  setActiveRole: () => {},
});

/**
 * Derives the active role from the current URL path on first mount.
 * Falls back to null so RoleGuard can initialise from the user's DB role.
 */
function getInitialRoleFromPath(): ActiveRole | null {
  const path = window.location.pathname;
  if (path.includes("/buyer")) return "buyer";
  if (path.includes("/seller")) return "seller";
  return null;
}

export function ActiveRoleProvider({ children }: { children: ReactNode }) {
  const [activeRole, setActiveRoleState] = useState<ActiveRole | null>(getInitialRoleFromPath);

  const setActiveRole = useCallback((role: ActiveRole) => {
    setActiveRoleState(role);
  }, []);

  return (
    <ActiveRoleContext.Provider value={{ activeRole, setActiveRole }}>
      {children}
    </ActiveRoleContext.Provider>
  );
}

export const useActiveRole = () => useContext(ActiveRoleContext);
