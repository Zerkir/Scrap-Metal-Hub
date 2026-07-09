import { useAdminAuthMe } from "@workspace/api-client-react";
import { Redirect } from "wouter";
import type { ComponentType } from "react";

/**
 * Guards founder-only admin routes using the separate admin session cookie
 * (email OTP login) instead of Clerk. A normal buyer/seller user has no
 * admin_session cookie and will always be redirected to /admin-login.
 */
export function AdminGuard({ component: Component }: { component: ComponentType }) {
  const { data, isLoading, isError } = useAdminAuthMe({ query: { retry: false } as any });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-muted-foreground font-mono">VERIFYING_ADMIN_SESSION...</div>
      </div>
    );
  }

  if (isError || !data) {
    return <Redirect to="/admin-login" />;
  }

  return <Component />;
}
