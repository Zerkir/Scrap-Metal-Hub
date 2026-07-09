import { useGetMySellerSummary, useGetMyListings, useGetMySellerAllocations, useGetMySellerProfile } from "@workspace/api-client-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency, formatWeight, formatDate } from "@/lib/format";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { FileText, Plus, Anchor, Truck, AlertTriangle, UserCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ActivityCounter } from "@/components/market/ActivityCounter";

export default function SellerDashboard() {
  const { data: summary, isLoading: isLoadingSummary } = useGetMySellerSummary();
  const { data: profile } = useGetMySellerProfile();
  const { data: listings, isLoading: isLoadingListings } = useGetMyListings();
  const { data: allocations, isLoading: isLoadingAllocations } = useGetMySellerAllocations();

  return (
    <AppLayout title="Seller Operations">
      {profile?.blacklisted && (
        <div className="mb-6 bg-destructive/10 border border-destructive/20 p-4 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-destructive" />
          <span className="font-mono text-sm text-destructive-foreground font-bold tracking-wider">
            ACCOUNT SUSPENDED: YOUR ACCOUNT HAS BEEN BLACKLISTED. PLEASE CONTACT ADMINISTRATION.
          </span>
        </div>
      )}

      {isLoadingSummary ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          {[1, 2, 3, 4].map(i => (
            <Card key={i} className="rounded-none border-border bg-sidebar/30 animate-pulse h-32" />
          ))}
        </div>
      ) : summary ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <StatCard title="Open Listings" value={summary.openListings} icon={<FileText className="h-4 w-4 text-primary" />} />
          <StatCard title="Active Escrow" value={formatCurrency(summary.activeEscrowValue)} icon={<span className="font-mono text-blue-400">₹</span>} />
          <StatCard title="Pending Shipments" value={summary.pendingShipments} icon={<Truck className="h-4 w-4 text-primary" />} />
          <StatCard title="Missed Deliveries" value={summary.missedDeliveries} icon={<AlertTriangle className={`h-4 w-4 ${summary.missedDeliveries > 0 ? "text-destructive" : "text-primary"}`} />} valueClass={summary.missedDeliveries > 0 ? "text-destructive" : ""} />
        </div>
      ) : null}

      {listings && listings.filter((l) => l.status === "open").length > 0 && (
        <div className="mb-8 flex flex-wrap gap-2">
          {Array.from(new Set(listings.filter((l) => l.status === "open").map((l) => l.material))).map((material) => (
            <ActivityCounter key={material} material={material} side="buyers" label={`buyers active for ${material}`} />
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Listings */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" /> Active Inventory
            </h2>
            <Link href="/seller/listings/new">
              <Button size="sm" className="h-8 rounded-none font-mono text-xs uppercase tracking-wider">
                <Plus className="h-3 w-3 mr-1" /> New Listing
              </Button>
            </Link>
          </div>
          
          {isLoadingListings ? (
            <div className="space-y-3">
              {[1, 2].map(i => <div key={i} className="h-24 bg-sidebar/30 animate-pulse border border-border" />)}
            </div>
          ) : listings && listings.filter(l => l.status === 'open').length > 0 ? (
            <div className="space-y-3">
              {listings.filter(l => l.status === 'open').slice(0, 5).map(listing => (
                <Link key={listing.id} href={`/seller/listings/${listing.id}`}>
                  <Card className="rounded-none border-border hover:border-primary/50 transition-colors cursor-pointer group bg-card">
                    <CardContent className="p-4 flex justify-between items-center">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono text-xs text-muted-foreground">ID:{listing.id.toString().padStart(5, '0')}</span>
                        </div>
                        <h3 className="font-semibold text-lg">{listing.material} <span className="text-muted-foreground text-sm font-normal">Grade {listing.grade}</span></h3>
                        <div className="flex gap-4 mt-2 font-mono text-sm text-muted-foreground">
                          <span>{formatWeight(listing.remainingQuantityTons)} AVAIL</span>
                          <span>EXP: {formatDate(listing.availableUntil)}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-medium text-xl">{formatCurrency(listing.askPricePerTon)}<span className="text-xs text-muted-foreground">/MT</span></div>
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
                <p className="text-muted-foreground mb-4">No active inventory.</p>
                <Link href="/seller/listings/new">
                  <Button variant="outline" className="rounded-none font-mono text-xs uppercase tracking-wider">List Material</Button>
                </Link>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Incoming Allocations */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Anchor className="h-5 w-5 text-primary" /> Incoming Contracts
            </h2>
          </div>
          
          {isLoadingAllocations ? (
            <div className="space-y-3">
              {[1, 2].map(i => <div key={i} className="h-24 bg-sidebar/30 animate-pulse border border-border" />)}
            </div>
          ) : allocations && allocations.length > 0 ? (
            <div className="space-y-3">
              {allocations.slice(0, 5).map(alloc => (
                <Link key={alloc.id} href={`/seller/listings/${alloc.listingId}`}>
                  <Card className="rounded-none border-border hover:border-primary/50 transition-colors cursor-pointer bg-card">
                    <CardContent className="p-4 flex justify-between items-center">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono text-xs text-muted-foreground">ALLOC:{alloc.id.toString().padStart(5, '0')}</span>
                          <StatusBadge status={alloc.status} />
                        </div>
                        <h3 className="font-medium text-base">{alloc.demand.material} - {alloc.demand.grade}</h3>
                        <div className="text-xs text-muted-foreground mt-1">
                          Buyer: <span className="font-medium text-foreground">{alloc.buyerName}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-medium text-lg text-primary">{formatCurrency(alloc.sellerPayout || (alloc.escrowAmount * 0.99 / 1.01))}</div>
                        <div className="text-xs text-muted-foreground font-mono">{formatWeight(alloc.quantity)}</div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          ) : (
            <Card className="rounded-none border-border bg-sidebar/30 border-dashed">
              <CardContent className="p-8 text-center flex flex-col items-center">
                <Anchor className="h-8 w-8 text-muted-foreground mb-3" />
                <p className="text-muted-foreground mb-2">No incoming allocations.</p>
                <p className="text-xs text-muted-foreground">Keep your inventory updated to attract buyers.</p>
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
      default: return 'bg-muted text-muted-foreground border-border';
    }
  };

  return (
    <Badge variant="outline" className={`rounded-none font-mono text-[10px] uppercase border ${getStatusColor(status)}`}>
      {status}
    </Badge>
  );
}