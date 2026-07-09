import React from "react";
import { Link, useLocation } from "wouter";
import { useGetMe, useAdminAuthLogout, useAdminAuthMe } from "@workspace/api-client-react";
import { useClerk } from "@clerk/react";
import { LogOut, LayoutDashboard, FileText, Anchor, User, ArrowLeftRight, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActiveRole } from "@/contexts/ActiveRoleContext";
import { useAdminMode, type AdminMode } from "@/contexts/AdminModeContext";
import { NotificationBell } from "@/components/market/NotificationBell";

interface LayoutProps {
  children: React.ReactNode;
  title: string;
}

const ADMIN_ROUTE_PREFIXES = ["/admin"];

export function AppLayout({ children, title }: LayoutProps) {
  const [location] = useLocation();
  const isAdminArea = ADMIN_ROUTE_PREFIXES.some((p) => location.startsWith(p));

  // The founder-only admin area never touches Clerk — useGetMe would 401
  // there since there is no Clerk user, so it's skipped entirely.
  if (isAdminArea) {
    return <AdminAppLayout title={title}>{children}</AdminAppLayout>;
  }
  return <TraderAppLayout title={title}>{children}</TraderAppLayout>;
}

function AdminAppLayout({ children, title }: LayoutProps) {
  const [location, navigate] = useLocation();
  const { data: session } = useAdminAuthMe();
  const { mode, setMode } = useAdminMode();
  const logout = useAdminAuthLogout();

  const navItems = [
    { href: "/admin", label: "Overview", icon: LayoutDashboard },
    { href: "/admin/market", label: "Live Market", icon: Globe },
    { href: "/admin/sellers", label: "Sellers", icon: User },
    { href: "/admin/disputes", label: "Disputes", icon: Anchor },
  ];

  const modes: { value: AdminMode; label: string }[] = [
    { value: "buyer", label: "Buyer View" },
    { value: "seller", label: "Seller View" },
    { value: "god", label: "God Mode" },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row font-sans">
      <aside className="w-full md:w-64 bg-sidebar border-r border-sidebar-border flex flex-col shrink-0">
        <div className="h-16 flex items-center px-6 border-b border-sidebar-border">
          <span className="flex items-center gap-2 text-primary font-bold text-xl tracking-tight">
            <img src={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/logo.svg`} alt="MetalX Logo" className="h-6 w-6" />
            METALX
          </span>
        </div>

        <div className="p-4 border-b border-sidebar-border bg-sidebar-accent/50">
          <div className="font-mono text-xs text-muted-foreground uppercase tracking-wider mb-1">FOUNDER</div>
          <div className="font-semibold text-sm truncate">{session?.email || "..."}</div>
          <div className="flex items-center mt-2">
            <span className="inline-block px-2 py-0.5 bg-primary/20 text-primary border border-primary/30 text-[10px] uppercase font-mono tracking-wider">
              ADMIN
            </span>
          </div>
        </div>

        {/* 3-mode switcher */}
        <div className="p-3 border-b border-sidebar-border flex flex-col gap-1">
          <div className="font-mono text-[10px] text-muted-foreground uppercase tracking-wider mb-1 px-1">View Mode</div>
          {modes.map((m) => (
            <button
              key={m.value}
              onClick={() => setMode(m.value)}
              className={`text-left px-3 py-2 font-mono text-xs uppercase tracking-wider border-l-2 transition-colors ${
                mode === m.value
                  ? "bg-primary/10 border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:bg-sidebar-accent"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <nav className="flex-1 py-4 px-3 flex flex-col gap-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-none font-medium text-sm transition-colors
                  ${
                    isActive
                      ? "bg-primary text-primary-foreground border-l-2 border-primary"
                      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground border-l-2 border-transparent"
                  }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-sidebar-border">
          <Button
            variant="ghost"
            className="w-full justify-start text-muted-foreground hover:text-foreground hover:bg-sidebar-accent rounded-none h-10 px-3"
            onClick={() => logout.mutate(undefined, { onSuccess: () => navigate("/admin-login") })}
          >
            <LogOut className="w-4 h-4 mr-2" />
            <span className="font-mono text-xs uppercase tracking-wider">Terminate Session</span>
          </Button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-16 border-b border-border bg-card/50 flex items-center px-6 shrink-0 backdrop-blur-sm sticky top-0 z-10">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        </header>
        <div className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </div>
      </main>
    </div>
  );
}

function TraderAppLayout({ children, title }: LayoutProps) {
  const [location] = useLocation();
  const { data: user } = useGetMe();
  const { signOut } = useClerk();
  const { activeRole, switchRole } = useActiveRole();

  // Nav items are driven by the active terminal, not the DB role.
  const getNavItems = () => {
    if (activeRole === "buyer") {
      return [
        { href: "/buyer", label: "Dashboard", icon: LayoutDashboard },
        { href: "/buyer/demands/new", label: "Post Demand", icon: FileText },
        { href: "/buyer/allocations", label: "Allocations", icon: Anchor },
      ];
    }
    if (activeRole === "seller") {
      return [
        { href: "/seller", label: "Dashboard", icon: LayoutDashboard },
        { href: "/seller/listings/new", label: "New Listing", icon: FileText },
      ];
    }
    return [];
  };

  const navItems = getNavItems();

  // The role badge shows which terminal is currently active.
  const displayRole = activeRole ?? user?.role ?? "GUEST";

  // Show the terminal switch only for non-admin users.
  const canSwitchTerminal = user?.role !== "admin" && activeRole !== null;
  const targetRole = activeRole === "buyer" ? "seller" : "buyer";
  const switchLabel =
    activeRole === "buyer" ? "Switch to Seller Terminal" : "Switch to Buyer Terminal";

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row font-sans">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-sidebar border-r border-sidebar-border flex flex-col shrink-0">
        <div className="h-16 flex items-center px-6 border-b border-sidebar-border">
          <Link href="/" className="flex items-center gap-2 text-primary font-bold text-xl tracking-tight">
            <img src={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/logo.svg`} alt="MetalX Logo" className="h-6 w-6" />
            METALX
          </Link>
        </div>

        {/* Operator identity */}
        <div className="p-4 border-b border-sidebar-border bg-sidebar-accent/50">
          <div className="font-mono text-xs text-muted-foreground uppercase tracking-wider mb-1">OPERATOR</div>
          <div className="font-semibold text-sm truncate">{user?.name || user?.email || "Unknown"}</div>
          <div className="flex items-center mt-2">
            <span className="inline-block px-2 py-0.5 bg-primary/20 text-primary border border-primary/30 text-[10px] uppercase font-mono tracking-wider">
              {displayRole}
            </span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-4 px-3 flex flex-col gap-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              location === item.href ||
              (location.startsWith(item.href) &&
                item.href !== "/buyer" &&
                item.href !== "/seller" &&
                item.href !== "/admin");

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-none font-medium text-sm transition-colors
                  ${
                    isActive
                      ? "bg-primary text-primary-foreground border-l-2 border-primary"
                      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground border-l-2 border-transparent"
                  }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Bottom actions */}
        <div className="p-4 border-t border-sidebar-border flex flex-col gap-1">
          {/* Terminal switch */}
          {canSwitchTerminal && (
            <Button
              variant="ghost"
              className="w-full justify-start text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-none h-10 px-3 border border-transparent hover:border-primary/30 transition-colors"
              onClick={() => switchRole(targetRole)}
            >
              <ArrowLeftRight className="w-4 h-4 mr-2 shrink-0" />
              <span className="font-mono text-xs uppercase tracking-wider truncate">{switchLabel}</span>
            </Button>
          )}

          {/* Sign out */}
          <Button
            variant="ghost"
            className="w-full justify-start text-muted-foreground hover:text-foreground hover:bg-sidebar-accent rounded-none h-10 px-3"
            onClick={() => signOut({ redirectUrl: import.meta.env.BASE_URL.replace(/\/$/, "") || "/" })}
          >
            <LogOut className="w-4 h-4 mr-2" />
            <span className="font-mono text-xs uppercase tracking-wider">Terminate Session</span>
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-16 border-b border-border bg-card/50 flex items-center justify-between px-6 shrink-0 backdrop-blur-sm sticky top-0 z-10">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <NotificationBell />
        </header>
        <div className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
