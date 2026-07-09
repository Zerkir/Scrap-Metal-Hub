import { useGetMyBuyerSummary, useGetMyDemands, useGetMyBuyerAllocations, useExportListings, getExportListingsQueryKey } from "@workspace/api-client-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatCurrency, formatWeight, formatDate } from "@/lib/format";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { FileText, Plus, Anchor, AlertTriangle, ArrowRight, Download } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ActivityCounter } from "@/components/market/ActivityCounter";
import { downloadListingsCsv } from "@/lib/csv-export";

export default function BuyerDashboard() {
  const { data: summary, isLoading: isLoadingSummary } = useGetMyBuyerSummary();
  const { data: demands, isLoading: isLoadingDemands } = useGetMyDemands();
  const { data: allocations, isLoading: isLoadingAllocations } = useGetMyBuyerAllocations();
  const exportListings = useExportListings(undefined, { query: { enabled: false, queryKey: getExportListingsQueryKey() } });

  const handleExport = async () => {
    const rows = await exportListings.refetch();
    if (rows.data) downloadListingsCsv(rows.data);
  };

  return (
    <AppLayout title="Buyer Operations">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {demands && demands.filter((d) => d.status === "open").length > 0 &&
            Array.from(new Set(demands.filter((d) => d.status === "open").map((d) => d.material))).map((material) => (
              <ActivityCounter key={material} material={material} side="sellers" label={`sellers active for ${material}`} />
            ))}
        </div>
        <Button variant="outline" size="sm" onClick={handleExport} className="rounded-none font-mono text-xs uppercase tracking-wider">
          <Download className="h-3.5 w-3.5 mr-2" /> Export Listings CSV
        </Button>
      </div>

      {isLoadingSummary ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          {[1, 2, 3, 4].map(i => (
            <Card key={i} className="rounded-none border-border bg-sidebar/30 animate-pulse h-32" />
          ))}
        </div>
      ) : summary ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <StatCard title="Active Demands" value={summary.openDemands} icon={<FileText className="h-4 w-4 text-primary" />} />
          <StatCard title="Live Allocations" value={summary.activeAllocations} icon={<Anchor className="h-4 w-4 text-primary" />} />
          <StatCard title="Total Escrowed" value={formatCurrency(summary.totalEscrowed)} icon={<span className="font-mono text-primary">₹</span>} />
          <StatCard 
            title="Action Required" 
            value={summary.pendingDisputeCount} 
            icon={<AlertTriangle className={`h-4 w-4 ${summary.pendingDisputeCount > 0 ? "text-destructive" : "text-primary"}`} />}
            valueClass={summary.pendingDisputeCount > 0 ? "text-destructive" : ""}
          />
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Demands */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" /> Active Demands
            </h2>
            <Link href="/buyer/demands/new">
              <Button size="sm" className="h-8 rounded-none font-mono text-xs uppercase tracking-wider">
                <Plus className="h-3 w-3 mr-1" /> Post Demand
              </Button>
            </Link>
          </div>
          
          {isLoadingDemands ? (
            <div className="space-y-3">
              {[1, 2].map(i => <div key={i} className="h-24 bg-sidebar/30 animate-pulse border border-border" />)}
            </div>
          ) : demands && demands.length > 0 ? (
            <div className="space-y-3">
              {demands.slice(0, 5).map(demand => (
                <Link key={demand.id} href={`/buyer/demands/${demand.id}`}>
                  <Card className="rounded-none border-border hover:border-primary/50 transition-colors cursor-pointer group bg-card">
                    <CardContent className="p-4 flex justify-between items-center">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono text-xs text-muted-foreground">ID:{demand.id.toString().padStart(5, '0')}</span>
                          <Badge variant="outline" className="rounded-none font-mono text-[10px] uppercase">{demand.status}</Badge>
                        </div>
                        <h3 className="font-semibold text-lg">{demand.material} <span className="text-muted-foreground text-sm font-normal">Grade {demand.grade}</span></h3>
                        <div className="flex gap-4 mt-2 font-mono text-sm text-muted-foreground">
                          <span>{formatWeight(demand.remainingQuantityTons)} / {formatWeight(demand.quantityNeededTons)} REMAINING</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-sm text-muted-foreground mb-1">TARGET PRICE</div>
                        <div className="font-mono font-medium">{formatCurrency(demand.maxPricePerTon)}<span className="text-xs text-muted-foreground">/MT</span></div>
                        <ArrowRight className="h-4 w-4 text-primary ml-auto mt-2 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          ) : (
            <Card className="rounded-none border-border bg-sidebar/30 border-dashed">
              <CardContent className="p-8 text-center flex flex-col items-center">
                <FileText className="h-8 w-8 text-muted-foreground mb-3" />
                <p className="text-muted-foreground mb-4">No active demands found.</p>
                <Link href="/buyer/demands/new">
                  <Button variant="outline" className="rounded-none font-mono text-xs uppercase tracking-wider">Create First Demand</Button>
                </Link>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Recent Allocations */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Anchor className="h-5 w-5 text-primary" /> Active Allocations
            </h2>
            <Link href="/buyer/allocations">
              <Button variant="ghost" size="sm" className="h-8 rounded-none font-mono text-xs uppercase tracking-wider">
                View All
              </Button>
            </Link>
          </div>
          
          {isLoadingAllocations ? (
            <div className="space-y-3">
              {[1, 2].map(i => <div key={i} className="h-24 bg-sidebar/30 animate-pulse border border-border" />)}
            </div>
          ) : allocations && allocations.length > 0 ? (
            <div className="space-y-3">
              {allocations.slice(0, 5).map(alloc => (
                <Card key={alloc.id} className="rounded-none border-border bg-card">
                  <CardContent className="p-4">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono text-xs text-muted-foreground">ALLOC:{alloc.id.toString().padStart(5, '0')}</span>
                          <StatusBadge status={alloc.status} />
                        </div>
                        <h3 className="font-medium text-base">{alloc.demand.material} - {alloc.demand.grade}</h3>
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-medium">{formatCurrency(alloc.escrowAmount)}</div>
                        <div className="text-xs text-muted-foreground font-mono">{formatWeight(alloc.quantity)}</div>
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between border-t border-border pt-3 mt-1">
                      <div className="text-xs text-muted-foreground">
                        Seller: <span className="font-medium text-foreground">{alloc.sellerName}</span>
                      </div>
                      <div className="text-xs font-mono text-muted-foreground">
                        DLV: {formatDate(alloc.deliveryDeadline)}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="rounded-none border-border bg-sidebar/30 border-dashed">
              <CardContent className="p-8 text-center flex flex-col items-center">
                <Anchor className="h-8 w-8 text-muted-foreground mb-3" />
                <p className="text-muted-foreground mb-2">No active allocations.</p>
                <p className="text-xs text-muted-foreground">Match with sellers on your demands to create allocations.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

function StatCard({ title, value, icon, valueClass = "" }: { title: string, value: string | number, icon: React.ReactNode, valueClass?: string }) {
  return (
    <Card className="rounded-none border-border bg-card">
      <CardContent className="p-5 flex flex-col justify-between h-full">
        <div className="flex items-start justify-between mb-4">
          <p className="text-sm font-mono text-muted-foreground uppercase tracking-wider">{title}</p>
          <div className="bg-sidebar p-2 rounded-none border border-border">{icon}</div>
        </div>
        <h3 className={`text-3xl font-mono tracking-tight ${valueClass}`}>{value}</h3>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status }: { status: string }) {
  const getStatusColor = (s: string) => {
    switch (s) {
      case 'reserved': return 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20';
      case 'escrowed': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
      case 'shipped': return 'bg-purple-500/10 text-purple-500 border-purple-500/20';
      case 'completed': return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'disputed': return 'bg-red-500/10 text-red-500 border-red-500/20';
      case 'cancelled':
      case 'refunded': return 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20';
      default: return 'bg-muted text-muted-foreground border-border';
    }
  };

  return (
    <Badge variant="outline" className={`rounded-none font-mono text-[10px] uppercase border ${getStatusColor(status)}`}>
      {status}
    </Badge>
  );
}