import { useState } from "react";
import { useRoute, useLocation } from "wouter";
import { 
  useGetMyListing, 
  useCloseListing,
  useMarkShipped,
  useRaiseDispute,
  useGetMySellerAllocations,
  getGetMyListingQueryKey,
  getGetMyListingsQueryKey,
  getGetMySellerAllocationsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { formatCurrency, formatWeight, formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { 
  ArrowLeft, Archive, Truck, AlertTriangle, ShieldCheck, CheckCircle2, 
  Anchor
} from "lucide-react";
import { 
  Dialog, DialogContent, DialogDescription, DialogFooter, 
  DialogHeader, DialogTitle, DialogTrigger 
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";

export default function ListingDetail() {
  const [, params] = useRoute("/seller/listings/:id");
  const [, setLocation] = useLocation();
  const id = params?.id ? parseInt(params.id, 10) : 0;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: listing, isLoading: isLoadingListing } = useGetMyListing(id, { 
    query: { enabled: !!id, queryKey: getGetMyListingQueryKey(id) } 
  });
  
  const { data: allocations, isLoading: isLoadingAllocations } = useGetMySellerAllocations();
  
  const closeListing = useCloseListing();
  const markShipped = useMarkShipped();
  const raiseDispute = useRaiseDispute();

  const [disputeReason, setDisputeReason] = useState("");
  const [activeModal, setActiveModal] = useState<"close" | "ship" | "dispute" | null>(null);
  const [selectedAllocId, setSelectedAllocId] = useState<number | null>(null);

  if (isLoadingListing || isLoadingAllocations) {
    return <AppLayout title="Listing Details"><div className="animate-pulse h-64 bg-sidebar/30 border border-border" /></AppLayout>;
  }

  if (!listing) {
    return <AppLayout title="Listing Details"><div className="text-destructive font-mono p-8 border border-destructive/20 bg-destructive/10">Listing not found</div></AppLayout>;
  }

  // Filter allocations for this specific listing
  const listingAllocations = allocations?.filter(a => a.listingId === id) || [];

  const handleClose = () => {
    closeListing.mutate({ id }, {
      onSuccess: () => {
        toast({ title: "Listing Closed", description: "Listing has been removed from the active market." });
        queryClient.invalidateQueries({ queryKey: getGetMyListingsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMyListingQueryKey(id) });
        setActiveModal(null);
      },
      onError: (error) => {
        toast({ title: "Failed to close", description: error instanceof Error ? error.message : "Unknown error", variant: "destructive" });
      }
    });
  };

  const handleShip = () => {
    if (!selectedAllocId) return;
    markShipped.mutate({ id: selectedAllocId }, {
      onSuccess: () => {
        toast({ title: "Status Updated", description: "Allocation marked as shipped." });
        queryClient.invalidateQueries({ queryKey: getGetMySellerAllocationsQueryKey() });
        setActiveModal(null);
      },
      onError: (error) => {
        toast({ title: "Update Failed", description: error instanceof Error ? error.message : "Unknown error", variant: "destructive" });
      }
    });
  };

  const handleDispute = () => {
    if (!selectedAllocId || !disputeReason) return;
    raiseDispute.mutate({ id: selectedAllocId, data: { reason: disputeReason } }, {
      onSuccess: () => {
        toast({ title: "Dispute Raised", description: "An administrator will review the case." });
        queryClient.invalidateQueries({ queryKey: getGetMySellerAllocationsQueryKey() });
        setActiveModal(null);
        setDisputeReason("");
      },
      onError: (error) => {
        toast({ title: "Failed to raise dispute", description: error instanceof Error ? error.message : "Unknown error", variant: "destructive" });
      }
    });
  };

  const sellThroughPercentage = Math.max(0, 100 - ((listing.remainingQuantityTons / listing.quantityTons) * 100));

  return (
    <AppLayout title="Inventory Management">
      <Button 
        variant="ghost" 
        onClick={() => setLocation("/seller")} 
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
                  <div className="font-mono text-xs text-muted-foreground mb-1">ID:{listing.id.toString().padStart(5, '0')}</div>
                  <CardTitle className="text-2xl font-mono uppercase">{listing.material}</CardTitle>
                  <CardDescription className="text-base text-foreground mt-1">Grade {listing.grade}</CardDescription>
                </div>
                <Badge variant="outline" className={`rounded-none font-mono text-[10px] uppercase ${listing.status === 'open' ? 'bg-primary/10 text-primary border-primary/20' : 'bg-muted text-muted-foreground border-border'}`}>
                  {listing.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-6 space-y-6">
              <div>
                <div className="flex justify-between text-sm mb-2 font-mono">
                  <span className="text-muted-foreground">Sell-through</span>
                  <span className="text-primary">{sellThroughPercentage.toFixed(1)}%</span>
                </div>
                <Progress value={sellThroughPercentage} className="h-2 rounded-none bg-sidebar border border-border" />
                <div className="flex justify-between text-xs mt-2 text-muted-foreground font-mono">
                  <span>{formatWeight(listing.quantityTons - listing.remainingQuantityTons)} ALLOCATED</span>
                  <span>{formatWeight(listing.remainingQuantityTons)} AVAIL</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
                <div>
                  <div className="text-xs text-muted-foreground font-mono mb-1 uppercase">Asking Price</div>
                  <div className="font-mono text-xl text-primary font-medium">{formatCurrency(listing.askPricePerTon)}<span className="text-sm text-muted-foreground font-normal">/MT</span></div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground font-mono mb-1 uppercase">Listed / Expires</div>
                  <div className="font-mono text-xs mb-1">{formatDate(listing.createdAt)}</div>
                  <div className="font-mono text-xs text-muted-foreground">{formatDate(listing.availableUntil)}</div>
                </div>
              </div>

              {listing.status === 'open' && (
                <div className="pt-6 border-t border-border">
                  <Button 
                    variant="outline" 
                    onClick={() => setActiveModal("close")}
                    className="w-full rounded-none font-mono text-xs uppercase tracking-wider hover:bg-sidebar"
                  >
                    <Archive className="w-4 h-4 mr-2" /> Close Listing
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Allocations */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-border">
            <Anchor className="h-5 w-5 text-primary" />
            <h2 className="text-xl font-semibold font-mono uppercase tracking-tight">Active Contracts</h2>
          </div>

          {listingAllocations.length > 0 ? (
            <div className="space-y-4">
              {listingAllocations.map(alloc => (
                <Card key={alloc.id} className="rounded-none border-border bg-card">
                  <div className="flex flex-col sm:flex-row sm:items-stretch">
                    <div className={`p-3 sm:w-32 flex flex-row sm:flex-col items-center justify-between sm:justify-center border-b sm:border-b-0 sm:border-r border-border shrink-0 ${getStatusBg(alloc.status)}`}>
                      <span className="font-mono text-[10px] text-muted-foreground">ALLOC:{alloc.id}</span>
                      <span className={`font-mono text-xs uppercase mt-1 ${getStatusColor(alloc.status)}`}>{alloc.status}</span>
                    </div>
                    
                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <div className="text-sm text-muted-foreground mb-1">
                            Buyer: <span className="font-medium text-foreground">{alloc.buyerName}</span>
                          </div>
                          <div className="font-mono text-sm">
                            {formatWeight(alloc.quantity)} @ {formatCurrency(alloc.pricePerTon)}/MT
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] text-muted-foreground font-mono uppercase mb-1">Net Payout (99%)</div>
                          <div className="font-mono text-lg font-bold text-emerald-500">
                            {formatCurrency(alloc.sellerPayout || (alloc.escrowAmount * 0.99 / 1.01))}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pt-3 border-t border-border gap-4">
                        <div className="font-mono text-xs text-muted-foreground">
                          DLV Deadline: <span className="text-foreground">{formatDate(alloc.deliveryDeadline)}</span>
                        </div>

                        <div className="flex gap-2 w-full sm:w-auto">
                          {alloc.status === 'reserved' && (
                            <div className="text-[10px] font-mono text-yellow-500 flex items-center border border-yellow-500/20 bg-yellow-500/10 px-3 py-1.5 uppercase w-full sm:w-auto justify-center">
                              Awaiting Buyer Escrow
                            </div>
                          )}

                          {alloc.status === 'escrowed' && (
                            <>
                              <Button 
                                size="sm" 
                                className="rounded-none font-mono uppercase text-[10px] tracking-wider bg-blue-600 hover:bg-blue-700 text-white flex-1 sm:flex-none"
                                onClick={() => { setSelectedAllocId(alloc.id); setActiveModal("ship"); }}
                              >
                                <Truck className="h-3 w-3 mr-1" /> Mark Shipped
                              </Button>
                            </>
                          )}

                          {alloc.status === 'shipped' && (
                            <div className="text-[10px] font-mono text-purple-500 flex items-center border border-purple-500/20 bg-purple-500/10 px-3 py-1.5 uppercase w-full sm:w-auto justify-center">
                              Awaiting Buyer Receipt
                            </div>
                          )}

                          {(alloc.status === 'escrowed' || alloc.status === 'shipped') && (
                            <Button 
                              variant="outline" 
                              size="sm" 
                              className="rounded-none font-mono uppercase text-[10px] tracking-wider border-destructive text-destructive hover:bg-destructive/10 flex-1 sm:flex-none"
                              onClick={() => { setSelectedAllocId(alloc.id); setActiveModal("dispute"); }}
                            >
                              <AlertTriangle className="h-3 w-3 mr-1" /> Dispute
                            </Button>
                          )}
                          
                          {alloc.status === 'completed' && (
                            <div className="text-[10px] font-mono text-emerald-500 flex items-center gap-1 border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 uppercase w-full sm:w-auto justify-center">
                              <CheckCircle2 className="h-3 w-3" /> Funds Released
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="rounded-none border-border bg-sidebar/30 border-dashed">
              <CardContent className="p-12 text-center text-muted-foreground">
                <p className="mb-2">No contracts for this listing yet.</p>
                <p className="text-xs font-mono uppercase">WAITING_FOR_MATCHES</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Action Modals */}
      <Dialog open={activeModal === "close"} onOpenChange={(open) => !open && setActiveModal(null)}>
        <DialogContent className="rounded-none border-border bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-mono uppercase flex items-center gap-2">
              <Archive className="w-5 h-5" /> Close Listing
            </DialogTitle>
            <DialogDescription className="pt-4 text-base">
              Are you sure you want to close this listing? The remaining material will no longer be visible to buyers. Existing contracts will not be affected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-6">
            <Button variant="outline" onClick={() => setActiveModal(null)} className="rounded-none font-mono">CANCEL</Button>
            <Button onClick={handleClose} disabled={closeListing.isPending} className="rounded-none font-mono bg-primary text-primary-foreground hover:bg-primary/90">
              {closeListing.isPending ? "PROCESSING..." : "CONFIRM CLOSURE"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={activeModal === "ship"} onOpenChange={(open) => !open && setActiveModal(null)}>
        <DialogContent className="rounded-none border-border bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-mono uppercase text-blue-500 flex items-center gap-2">
              <Truck className="w-5 h-5" /> Register Shipment
            </DialogTitle>
            <DialogDescription className="pt-4 text-base">
              Confirm that you have dispatched the material to the buyer. The buyer will be notified to confirm receipt.
            </DialogDescription>
          </DialogHeader>
          <div className="bg-sidebar/50 border border-border p-4 my-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
              <p className="text-sm text-muted-foreground">Escrow funds are secured. You are guaranteed payment once the buyer confirms receipt or after the dispute window expires.</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveModal(null)} className="rounded-none font-mono">CANCEL</Button>
            <Button onClick={handleShip} disabled={markShipped.isPending} className="rounded-none font-mono bg-blue-600 hover:bg-blue-700 text-white">
              {markShipped.isPending ? "PROCESSING..." : "CONFIRM SHIPMENT"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={activeModal === "dispute"} onOpenChange={(open) => !open && setActiveModal(null)}>
        <DialogContent className="rounded-none border-border bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-mono uppercase text-destructive flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" /> Raise Dispute
            </DialogTitle>
            <DialogDescription className="pt-4">
              If the buyer is unresponsive or rejecting valid material, raise a dispute. Admin intervention required.
            </DialogDescription>
          </DialogHeader>
          <div className="my-4 space-y-3">
            <Label htmlFor="reason" className="font-mono uppercase text-xs">Dispute Reason</Label>
            <Textarea 
              id="reason" 
              value={disputeReason} 
              onChange={(e) => setDisputeReason(e.target.value)} 
              placeholder="Provide detailed information..."
              className="rounded-none border-border bg-sidebar min-h-[100px]"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveModal(null)} className="rounded-none font-mono">CANCEL</Button>
            <Button variant="destructive" onClick={handleDispute} disabled={raiseDispute.isPending || !disputeReason} className="rounded-none font-mono">
              {raiseDispute.isPending ? "PROCESSING..." : "SUBMIT DISPUTE"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </AppLayout>
  );
}

function getStatusBg(status: string) {
  switch (status) {
    case 'reserved': return 'bg-yellow-500/5';
    case 'escrowed': return 'bg-blue-500/5';
    case 'shipped': return 'bg-purple-500/5';
    case 'completed': return 'bg-emerald-500/5';
    case 'disputed': return 'bg-red-500/5';
    default: return 'bg-sidebar/30';
  }
}

function getStatusColor(status: string) {
  switch (status) {
    case 'reserved': return 'text-yellow-500';
    case 'escrowed': return 'text-blue-500';
    case 'shipped': return 'text-purple-500';
    case 'completed': return 'text-emerald-500';
    case 'disputed': return 'text-red-500';
    default: return 'text-muted-foreground';
  }
}