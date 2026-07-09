import { useState } from "react";
import { useRoute, useLocation } from "wouter";
import { 
  useGetMyDemand, 
  useGetDemandMatches, 
  useCheckDemandLiveAllocations,
  useDeleteDemand,
  useCreateAllocation,
  getGetMyDemandQueryKey,
  getGetDemandMatchesQueryKey,
  getCheckDemandLiveAllocationsQueryKey,
  getGetMyDemandsQueryKey,
  getGetMyBuyerAllocationsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { formatCurrency, formatWeight, formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { 
  ArrowLeft, FileText, Activity, AlertTriangle, 
  Trash2, Factory, Link as LinkIcon, CheckCircle2 
} from "lucide-react";
import { 
  Dialog, DialogContent, DialogDescription, DialogFooter, 
  DialogHeader, DialogTitle, DialogTrigger 
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { PriceDistributionChart } from "@/components/market/PriceDistributionChart";
import { PriceTrendChart } from "@/components/market/PriceTrendChart";
import { PriceAlertPanel } from "@/components/market/PriceAlertPanel";

export default function DemandDetail() {
  const [, params] = useRoute("/buyer/demands/:id");
  const [, setLocation] = useLocation();
  const id = params?.id ? parseInt(params.id, 10) : 0;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: demand, isLoading: isLoadingDemand } = useGetMyDemand(id, { 
    query: { enabled: !!id, queryKey: getGetMyDemandQueryKey(id) } 
  });
  
  const { data: matches, isLoading: isLoadingMatches } = useGetDemandMatches(id, { 
    query: { enabled: !!id && demand?.status === 'open', queryKey: getGetDemandMatchesQueryKey(id) } 
  });
  
  const { data: liveCheck } = useCheckDemandLiveAllocations(id, { 
    query: { enabled: !!id, queryKey: getCheckDemandLiveAllocationsQueryKey(id) } 
  });

  const deleteDemand = useDeleteDemand();
  const createAllocation = useCreateAllocation();

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [allocationListingId, setAllocationListingId] = useState<number | null>(null);
  const [allocationQuantity, setAllocationQuantity] = useState<number>(0);

  if (isLoadingDemand) {
    return <AppLayout title="Demand Details"><div className="animate-pulse h-64 bg-sidebar/30 border border-border" /></AppLayout>;
  }

  if (!demand) {
    return <AppLayout title="Demand Details"><div className="text-destructive font-mono p-8 border border-destructive/20 bg-destructive/10">Demand not found</div></AppLayout>;
  }

  const handleDelete = (confirmCascade: boolean) => {
    deleteDemand.mutate({ id, data: { confirmCascade } }, {
      onSuccess: (result) => {
        toast({
          title: "Demand Deleted",
          description: result.cancelledAllocations > 0 
            ? `Deleted with ${result.cancelledAllocations} allocations cancelled.`
            : "Demand successfully removed.",
        });
        queryClient.invalidateQueries({ queryKey: getGetMyDemandsQueryKey() });
        setLocation("/buyer");
      },
      onError: (error) => {
        toast({
          title: "Failed to delete demand",
          description: error instanceof Error ? error.message : "Unknown error",
          variant: "destructive",
        });
      }
    });
  };

  const handleReserve = () => {
    if (!allocationListingId || allocationQuantity <= 0) return;

    createAllocation.mutate({ 
      data: { 
        demandId: id, 
        listingId: allocationListingId, 
        quantity: allocationQuantity 
      } 
    }, {
      onSuccess: () => {
        toast({
          title: "Allocation Reserved",
          description: "Successfully reserved material. Please proceed to escrow.",
        });
        setAllocationListingId(null);
        queryClient.invalidateQueries({ queryKey: getGetMyDemandQueryKey(id) });
        queryClient.invalidateQueries({ queryKey: getGetDemandMatchesQueryKey(id) });
        queryClient.invalidateQueries({ queryKey: getGetMyBuyerAllocationsQueryKey() });
      },
      onError: (error) => {
        toast({
          title: "Failed to reserve",
          description: error instanceof Error ? error.message : "Unknown error",
          variant: "destructive",
        });
      }
    });
  };

  const fulfillmentPercentage = Math.max(0, 100 - ((demand.remainingQuantityTons / demand.quantityNeededTons) * 100));

  return (
    <AppLayout title="Demand Specifications">
      <Button 
        variant="ghost" 
        onClick={() => setLocation("/buyer")} 
        className="mb-6 rounded-none font-mono text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground px-0"
      >
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to Dashboard
      </Button>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Column: Details */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="rounded-none border-border bg-card">
            <CardHeader className="border-b border-border bg-sidebar/30 pb-4">
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-mono text-xs text-muted-foreground mb-1">ID:{demand.id.toString().padStart(5, '0')}</div>
                  <CardTitle className="text-2xl font-mono uppercase">{demand.material}</CardTitle>
                  <CardDescription className="text-base text-foreground mt-1">Grade {demand.grade}</CardDescription>
                </div>
                <Badge variant="outline" className={`rounded-none font-mono text-[10px] uppercase ${demand.status === 'open' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-destructive/10 text-destructive border-destructive/20'}`}>
                  {demand.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-6 space-y-6">
              <div>
                <div className="flex justify-between text-sm mb-2 font-mono">
                  <span className="text-muted-foreground">Fulfillment</span>
                  <span className="text-primary">{fulfillmentPercentage.toFixed(1)}%</span>
                </div>
                <Progress value={fulfillmentPercentage} className="h-2 rounded-none bg-sidebar border border-border" />
                <div className="flex justify-between text-xs mt-2 text-muted-foreground font-mono">
                  <span>{formatWeight(demand.quantityNeededTons - demand.remainingQuantityTons)} SECURED</span>
                  <span>{formatWeight(demand.remainingQuantityTons)} REMAINING</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
                <div>
                  <div className="text-xs text-muted-foreground font-mono mb-1 uppercase">Target Price Range</div>
                  <div className="font-mono">{formatCurrency(demand.minPricePerTon)}</div>
                  <div className="font-mono text-muted-foreground text-sm">to</div>
                  <div className="font-mono font-medium">{formatCurrency(demand.maxPricePerTon)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground font-mono mb-1 uppercase">Created</div>
                  <div className="font-mono text-sm">{formatDate(demand.createdAt)}</div>
                </div>
              </div>

              {demand.status === 'open' && (
                <div className="pt-6 border-t border-border">
                  <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                    <DialogTrigger asChild>
                      <Button variant="outline" className="w-full rounded-none border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive font-mono text-xs uppercase tracking-wider">
                        <Trash2 className="w-4 h-4 mr-2" /> Terminate Demand
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="rounded-none border-border bg-card sm:max-w-md">
                      <DialogHeader>
                        <DialogTitle className="font-mono uppercase text-destructive flex items-center gap-2">
                          <AlertTriangle className="w-5 h-5" /> Confirm Termination
                        </DialogTitle>
                        <DialogDescription className="pt-4 text-base">
                          Are you sure you want to delete this demand?
                        </DialogDescription>
                      </DialogHeader>
                      
                      {liveCheck?.hasLiveAllocations && (
                        <div className="bg-destructive/10 border border-destructive/20 p-4 mt-4 text-sm text-destructive-foreground">
                          <p className="font-bold mb-2">Warning: Active Allocations Detected</p>
                          <p>You have {liveCheck.liveCount} active allocation(s) for this demand. Deleting it will cancel these allocations and refund {formatCurrency(liveCheck.estimatedRefundAmount)} to your account.</p>
                        </div>
                      )}

                      <DialogFooter className="mt-6 flex-col sm:flex-row gap-2">
                        <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)} className="rounded-none font-mono w-full sm:w-auto">
                          CANCEL
                        </Button>
                        <Button 
                          variant="destructive" 
                          onClick={() => handleDelete(liveCheck?.hasLiveAllocations || false)}
                          disabled={deleteDemand.isPending}
                          className="rounded-none font-mono w-full sm:w-auto"
                        >
                          {deleteDemand.isPending ? "PROCESSING..." : "CONFIRM TERMINATION"}
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Market Matches */}
        <div className="lg:col-span-2 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <PriceDistributionChart material={demand.material} grade={demand.grade} />
            <PriceAlertPanel material={demand.material} grade={demand.grade} />
          </div>
          <PriceTrendChart material={demand.material} grade={demand.grade} />

          <div className="flex items-center gap-2 pb-2 border-b border-border pt-2">
            <Activity className="h-5 w-5 text-primary" />
            <h2 className="text-xl font-semibold font-mono uppercase tracking-tight">Market Book</h2>
          </div>

          {demand.status !== 'open' ? (
            <Card className="rounded-none border-border bg-sidebar/30 border-dashed">
              <CardContent className="p-12 text-center text-muted-foreground font-mono">
                MARKET_BOOK_CLOSED
              </CardContent>
            </Card>
          ) : isLoadingMatches ? (
            <div className="space-y-2">
              {[1, 2, 3].map(i => <div key={i} className="h-20 bg-sidebar/30 animate-pulse border border-border" />)}
            </div>
          ) : matches && matches.length > 0 ? (
            <div className="space-y-3">
              {matches.map(match => (
                <Card key={match.id} className="rounded-none border-border bg-card overflow-hidden">
                  <div className="flex flex-col sm:flex-row sm:items-stretch">
                    {/* Match Score Indicator */}
                    <div className="flex flex-row sm:flex-col items-center justify-between sm:justify-center p-3 sm:w-20 bg-sidebar/50 border-b sm:border-b-0 sm:border-r border-border shrink-0">
                      <span className="text-[10px] font-mono uppercase text-muted-foreground">SCORE</span>
                      <span className="font-mono text-lg font-medium text-primary">{(match.matchScore * 100).toFixed(0)}</span>
                    </div>
                    
                    <div className="p-4 flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <Factory className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium">{match.sellerName}</span>
                          <span className="text-xs text-muted-foreground font-mono ml-2">ID:{match.id}</span>
                        </div>
                        <div className="font-mono text-sm">
                          Avail: <span className="text-primary">{formatWeight(match.remainingQuantityTons)}</span> 
                          <span className="mx-2 text-border">|</span>
                          Valid til: {formatDate(match.availableUntil)}
                        </div>
                      </div>
                      
                      <div className="flex items-center sm:items-end justify-between sm:flex-col gap-4 sm:gap-2">
                        <div className="text-right">
                          <div className="font-mono text-xl font-bold">{formatCurrency(match.askPricePerTon)}<span className="text-sm font-normal text-muted-foreground">/MT</span></div>
                          <div className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">Asking Price</div>
                        </div>
                        
                        <Dialog open={allocationListingId === match.id} onOpenChange={(open) => {
                          if (open) {
                            setAllocationListingId(match.id);
                            setAllocationQuantity(Math.min(match.remainingQuantityTons, demand.remainingQuantityTons));
                          } else {
                            setAllocationListingId(null);
                          }
                        }}>
                          <DialogTrigger asChild>
                            <Button size="sm" className="rounded-none font-mono text-xs uppercase tracking-wider h-8">
                              Reserve
                            </Button>
                          </DialogTrigger>
                          <DialogContent className="rounded-none border-border bg-card">
                            <DialogHeader>
                              <DialogTitle className="font-mono uppercase flex items-center gap-2">
                                <LinkIcon className="h-5 w-5 text-primary" /> Execute Allocation
                              </DialogTitle>
                              <DialogDescription>
                                Secure materials from {match.sellerName} at {formatCurrency(match.askPricePerTon)}/MT.
                              </DialogDescription>
                            </DialogHeader>
                            
                            <div className="py-6 space-y-6">
                              <div className="grid grid-cols-2 gap-4 p-4 bg-sidebar/50 border border-border">
                                <div>
                                  <div className="text-[10px] uppercase font-mono text-muted-foreground mb-1">Your Demand</div>
                                  <div className="font-mono">{formatWeight(demand.remainingQuantityTons)} remaining</div>
                                </div>
                                <div>
                                  <div className="text-[10px] uppercase font-mono text-muted-foreground mb-1">Seller Available</div>
                                  <div className="font-mono">{formatWeight(match.remainingQuantityTons)} available</div>
                                </div>
                              </div>

                              <div className="space-y-3">
                                <Label htmlFor="quantity" className="font-mono uppercase text-xs">Quantity to Reserve (MT)</Label>
                                <Input 
                                  id="quantity" 
                                  type="number" 
                                  value={allocationQuantity}
                                  onChange={(e) => setAllocationQuantity(Number(e.target.value))}
                                  max={Math.min(match.remainingQuantityTons, demand.remainingQuantityTons)}
                                  min={0.1}
                                  step={0.1}
                                  className="font-mono rounded-none border-border bg-sidebar h-12 text-lg"
                                />
                                <p className="text-[10px] text-muted-foreground font-mono uppercase">
                                  Est. Escrow Total: {formatCurrency(allocationQuantity * match.askPricePerTon * 1.01)} (includes 1% platform fee)
                                </p>
                              </div>
                            </div>
                            
                            <DialogFooter>
                              <Button variant="outline" onClick={() => setAllocationListingId(null)} className="rounded-none font-mono uppercase">Cancel</Button>
                              <Button 
                                onClick={handleReserve} 
                                disabled={createAllocation.isPending || allocationQuantity <= 0 || allocationQuantity > Math.min(match.remainingQuantityTons, demand.remainingQuantityTons)}
                                className="rounded-none font-mono uppercase"
                              >
                                {createAllocation.isPending ? "PROCESSING..." : "CONFIRM RESERVATION"}
                              </Button>
                            </DialogFooter>
                          </DialogContent>
                        </Dialog>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="rounded-none border-border bg-sidebar/30 border-dashed">
              <CardContent className="p-12 text-center flex flex-col items-center">
                <FileText className="h-8 w-8 text-muted-foreground mb-3" />
                <p className="text-muted-foreground mb-2">No matching sellers currently available.</p>
                <p className="text-xs text-muted-foreground font-mono">MARKET_SCAN_ACTIVE</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
