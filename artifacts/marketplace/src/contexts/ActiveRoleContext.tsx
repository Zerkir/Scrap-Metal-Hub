import { createContext, useContext, useState, useCallback, type ReactNode } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";

export type ActiveRole = "buyer" | "seller";

interface ActiveRoleContextValue {
  activeRole: ActiveRole | null;
  /** Set without navigating — used during initialization. */
  setActiveRole: (role: ActiveRole) => void;
  /** Switch role, flush stale queries, and navigate to the new terminal. */
  switchRole: (role: ActiveRole) => void;
}

const ActiveRoleContext = createContext<ActiveRoleContextValue>({
  activeRole: null,
  setActiveRole: () => {},
  switchRole: () => {},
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

/**
 * Query key path prefixes owned by each terminal.
 * When switching away from a terminal we cancel in-flight requests and
 * remove the cache for that terminal's queries so stale data never leaks.
 */
const BUYER_QUERY_PATHS = ["/api/my/demands", "/api/my/buyer-summary", "/api/my/allocations"];
const SELLER_QUERY_PATHS = ["/api/my/listings", "/api/my/seller"];

export function ActiveRoleProvider({ children }: { children: ReactNode }) {
  const [activeRole, setActiveRoleState] = useState<ActiveRole | null>(getInitialRoleFromPath);
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();

  const setActiveRole = useCallback((role: ActiveRole) => {
    setActiveRoleState(role);
  }, []);

  const switchRole = useCallback(
    (role: ActiveRole) => {
      if (role === activeRole) return;

      // 1. Cancel every in-flight request — components unmounting won't auto-cancel
      //    if the request already left the network layer.
      queryClient.cancelQueries();

      // 2. Remove cached data that belongs to the terminal we're leaving, so the
      //    new terminal starts fresh when the user switches back.
      const pathsToEvict = role === "buyer" ? SELLER_QUERY_PATHS : BUYER_QUERY_PATHS;
      queryClient.removeQueries({
        predicate: (query) => {
          const key = query.queryKey[0];
          return (
            typeof key === "string" && pathsToEvict.some((p) => key.startsWith(p))
          );
        },
      });

      setActiveRoleState(role);
      navigate(role === "buyer" ? "/buyer" : "/seller");
    },
    [activeRole, navigate, queryClient],
  );

  return (
    <ActiveRoleContext.Provider value={{ activeRole, setActiveRole, switchRole }}>
      {children}
    </ActiveRoleContext.Provider>
  );
}

export const useActiveRole = () => useContext(ActiveRoleContext);
