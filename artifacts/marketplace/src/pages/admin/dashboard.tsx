import {
  useAdminGetSummary,
  useHealthCheck,
} from "@workspace/api-client-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { useAdminMode } from "@/contexts/AdminModeContext";
import {
  Users,
  FileText,
  Anchor,
  AlertTriangle,
  ShieldCheck,
  Activity,
} from "lucide-react";

export default function AdminDashboard() {
  const { data: summary, isLoading } = useAdminGetSummary();
  const { data: health } = useHealthCheck();
  const { mode } = useAdminMode();

  const modeLabel =
    mode === "buyer"
      ? "BUYER VIEW"
      : mode === "seller"
        ? "SELLER VIEW"
        : "FULL ACCESS";

  return (
    <AppLayout title="System Overview">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-sidebar border border-border">
          <span className="font-mono text-xs uppercase tracking-wider text-primary">
            VIEWING AS: {modeLabel}
          </span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-sidebar border border-border">
          <Activity className="h-4 w-4 text-primary" />
          <span className="font-mono text-xs uppercase tracking-wider">
            SYSTEM STATUS:{" "}
            {health?.status === "ok" ? (
              <span className="text-emerald-500 font-bold">ONLINE</span>
            ) : (
              <span className="text-destructive font-bold">OFFLINE</span>
            )}
          </span>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <Card
              key={i}
              className="rounded-none border-border bg-sidebar/30 animate-pulse h-32"
            />
          ))}
        </div>
      ) : summary ? (
        <>
          <h2 className="text-sm font-mono text-muted-foreground uppercase tracking-wider mb-4 mt-2">
            Network Statistics
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            {(mode === "god" || mode === "seller") && (
              <StatCard
                title="Total Sellers"
                value={summary.totalSellers}
                icon={<Users className="h-4 w-4 text-primary" />}
              />
            )}
            {(mode === "god" || mode === "buyer") && (
              <StatCard
                title="Total Buyers"
                value={summary.totalBuyers}
                icon={<Users className="h-4 w-4 text-secondary" />}
              />
            )}
            {(mode === "god" || mode === "seller") && (
              <StatCard
                title="Open Listings"
                value={summary.openListings}
                icon={<FileText className="h-4 w-4 text-primary" />}
              />
            )}
            {(mode === "god" || mode === "buyer") && (
              <StatCard
                title="Open Demands"
                value={summary.openDemands}
                icon={<FileText className="h-4 w-4 text-secondary" />}
              />
            )}
          </div>

          <h2 className="text-sm font-mono text-muted-foreground uppercase tracking-wider mb-4 mt-8">
            Financial & Risk
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <StatCard
              title="Active Allocations"
              value={summary.activeAllocations}
              icon={<Anchor className="h-4 w-4 text-primary" />}
            />
            <StatCard
              title="Total Escrowed"
              value={formatCurrency(summary.totalEscrowed)}
              icon={<ShieldCheck className="h-4 w-4 text-blue-500" />}
            />
            <StatCard
              title="Completed Value"
              value={formatCurrency(summary.totalCompletedValue)}
              icon={<span className="font-mono text-emerald-500">₹</span>}
            />
            <StatCard
              title="Pending Disputes"
              value={summary.pendingDisputes}
              icon={
                <AlertTriangle
                  className={`h-4 w-4 ${summary.pendingDisputes > 0 ? "text-destructive" : "text-primary"}`}
                />
              }
              valueClass={summary.pendingDisputes > 0 ? "text-destructive" : ""}
            />
          </div>

          {mode === "god" && summary.blacklistedSellers > 0 && (
            <div className="bg-destructive/10 border border-destructive/20 p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AlertTriangle className="h-5 w-5 text-destructive" />
                <span className="font-mono text-sm text-destructive-foreground">
                  {summary.blacklistedSellers} SELLER(S) CURRENTLY BLACKLISTED
                </span>
              </div>
            </div>
          )}
        </>
      ) : null}
    </AppLayout>
  );
}

function StatCard({
  title,
  value,
  icon,
  valueClass = "",
}: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  valueClass?: string;
}) {
  return (
    <Card className="rounded-none border-border bg-card">
      <CardContent className="p-5 flex flex-col justify-between h-full">
        <div className="flex items-start justify-between mb-4">
          <p className="text-sm font-mono text-muted-foreground uppercase tracking-wider">
            {title}
          </p>
          <div className="bg-sidebar p-2 rounded-none border border-border">
            {icon}
          </div>
        </div>
        <h3 className={`text-3xl font-mono tracking-tight ${valueClass}`}>
          {value}
        </h3>
      </CardContent>
    </Card>
  );
}
