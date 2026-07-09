import { User } from "@workspace/api-client-react";

export function getRoleRedirectUrl(user: User | null | undefined): string {
  if (!user) return "/";
  if (!user.role) return "/onboarding";
  if (user.role === "buyer") return "/buyer";
  if (user.role === "seller") return "/seller";
  if (user.role === "admin") return "/admin";
  return "/";
}
