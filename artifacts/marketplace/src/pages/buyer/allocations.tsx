import { useState } from "react";
import { 
  useGetMyBuyerAllocations,
  useFundEscrow,
  useConfirmReceipt,
  useRaiseDispute,
  useCancelAllocation,
  getGetMyBuyerAllocationsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { formatCurrency, formatWeight, formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { 
  Anchor, ArrowRight, ShieldCheck, Truck, 
  CheckCircle2, AlertTriangle, XCircle 
} from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export default function BuyerAllocations() {
  const { data: allocations, isLoading } = useGetMyBuyerAllocations();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const fundEscrow = useFundEscrow();
  const confirmReceipt = useConfirmReceipt();
  const raiseDispute = useRaiseDispute();
  const cancelAllocation = useCancelAllocation();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [activeModal, setActiveModal] = useState<"fund" | "confirm" | "dispute" | "cancel" | null>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: getGetMyBuyerAllocationsQueryKey() });
    setSelectedId(null);
    setActiveModal(null);
    setDisputeReason("");
  };

  const handleAction = (action: "fund" | "confirm" | "dispute" | "cancel") => {
    if (!selectedId) return;

    const onSuccess = (msg: string) => {
      toast({ title: "Success", description: msg });
      invalidate();
    };

    const onError = (e: any) => {
      toast({ title: "Action Failed", description: e.message || "Unknown error", variant: "destructive" });
    };

    switch (action) {
      case "fund":
        fundEscrow.mutate({ id: selectedId }, { onSuccess: () => onSuccess("Escrow funded successfully."), onError });
        break;
      case "confirm":
        confirmReceipt.mutate({ id: selectedId }, { onSuccess: () => onSuccess("Receipt confirmed. Escrow released to seller."), onError });
        break;
      case "dispute":
        if (!disputeReason) {
          toast({ title: "Required", description: "Please provide a reason for the dispute", variant: "destructive" });
          return;
        }
        raiseDispute.mutate({ id: selectedId, data: { reason: disputeReason } }, { onSuccess: () => onSuccess("Dispute raised. Admin will review."), onError });
        break;
      case "cancel":
        cancelAllocation.mutate({ id: selectedId }, { onSuccess: () => onSuccess("Allocation cancelled successfully."), onError });
        break;
    }
  };

  return (
    <AppLayout title="Allocation Control">
      <div className="flex items-center gap-2 mb-6">
        <Anchor className="h-5 w-5 text-primary" />
        <h2 className="text-xl font-mono uppercase tracking-tight">Active Contracts</h2>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map(i => <div key={i} className="h-32 bg-sidebar/30 animate-pulse border border-border" />)}
        </div>
      ) : allocations && allocations.length > 0 ? (
        <div className="space-y-4">
          {allocations.map(alloc => (
            <Card key={alloc.id} className="rounded-none border-border bg-card overflow-hidden">
              <div className="flex flex-col md:flex-row md:items-stretch">
                {/* Status Column */}
                <div className={`p-4 md:w-48 flex flex-col justify-center items-start md:items-center border-b md:border-b-0 md:border-r border-border shrink-0 ${getStatusBg(alloc.status)}`}>
                  <div className="font-mono text-xs text-muted-foreground mb-2">ALLOC:{alloc.id.toString().padStart(5, '0')}</div>
                  <Badge variant="outline" className={`rounded-none font-mono text-xs uppercase bg-background/50 border-current ${getStatusColor(alloc.status)}`}>
                    {alloc.status}
                  </Badge>
                </div>
                
                {/* Details Column */}
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div className="flex flex-col sm:flex-row justify-between gap-4 mb-4">
                    <div>
                      <h3 className="font-semibold text-lg">{alloc.demand.material} <span className="font-normal text-muted-foreground text-sm">Grade {alloc.demand.grade}</span></h3>
                      <div className="text-sm text-muted-foreground mt-1">
                        Seller: <span className="font-medium text-foreground">{alloc.sellerName}</span>
                      </div>
                    </div>
                    <div className="sm:text-right">
                      <div className="font-mono text-xl font-bold">{formatCurrency(alloc.escrowAmount)}</div>
                      <div className="font-mono text-sm text-muted-foreground">
                        {formatWeight(alloc.quantity)} @ {formatCurrency(alloc.pricePerTon)}/MT
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pt-4 border-t border-border gap-4">
                    <div className="font-mono text-xs text-muted-foreground">
                      DLV: <span className="text-foreground">{formatDate(alloc.deliveryDeadline)}</span>
                    </div>

                    <div className="flex gap-2 w-full sm:w-auto">
                      {/* State Machine Actions */}
                      {alloc.status === 'reserved' && (
                        <>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="rounded-none font-mono uppercase text-[10px] tracking-wider border-destructive text-destructive hover:bg-destructive/10 flex-1 sm:flex-none"
                            onClick={() => { setSelectedId(alloc.id); setActiveModal("cancel"); }}
                          >
                            <XCircle className="h-3 w-3 mr-1" /> Cancel
                          </Button>
                          <Button 
                            size="sm" 
                            className="rounded-none font-mono uppercase text-[10px] tracking-wider bg-blue-600 hover:bg-blue-700 text-white flex-1 sm:flex-none"
                            onClick={() => { setSelectedId(alloc.id); setActiveModal("fund"); }}
                          >
                            <ShieldCheck className="h-3 w-3 mr-1" /> Fund Escrow
                          </Button>
                        </>
                      )}

                      {alloc.status === 'escrowed' && (
                        <div className="text-[10px] font-mono text-blue-500 flex items-center border border-blue-500/20 bg-blue-500/10 px-3 py-1.5 uppercase">
                          Awaiting Seller Shipment
                        </div>
                      )}

                      {alloc.status === 'shipped' && (
                        <>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="rounded-none font-mono uppercase text-[10px] tracking-wider border-destructive text-destructive hover:bg-destructive/10 flex-1 sm:flex-none"
                            onClick={() => { setSelectedId(alloc.id); setActiveModal("dispute"); }}
                          >
                            <AlertTriangle className="h-3 w-3 mr-1" /> Dispute
                          </Button>
                          <Button 
                            size="sm" 
                            className="rounded-none font-mono uppercase text-[10px] tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white flex-1 sm:flex-none"
                            onClick={() => { setSelectedId(alloc.id); setActiveModal("confirm"); }}
                          >
                            <CheckCircle2 className="h-3 w-3 mr-1" /> Confirm Receipt
                          </Button>
                        </>
                      )}
                      
                      {alloc.status === 'disputed' && (
                        <div className="text-[10px] font-mono text-red-500 flex items-center border border-red-500/20 bg-red-500/10 px-3 py-1.5 uppercase">
                          Under Admin Review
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
          <CardContent className="p-16 text-center flex flex-col items-center">
            <Anchor className="h-12 w-12 text-muted-foreground mb-4 opacity-50" />
            <p className="text-lg font-medium mb-2">No Active Allocations</p>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              You haven't reserved any materials yet. Create a demand and match with sellers to start trading.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Action Modals */}
      <Dialog open={activeModal === "fund"} onOpenChange={(open) => !open && setActiveModal(null)}>
        <DialogContent className="rounded-none border-border bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-mono uppercase text-blue-500 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5" /> Fund Escrow
            </DialogTitle>
            <DialogDescription className="pt-4 text-base">
              Transfer funds to the secure platform escrow. The seller will be notified to ship the material once funds are secured.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-6">
            <Button variant="outline" onClick={() => setActiveModal(null)} className="rounded-none font-mono">CANCEL</Button>
            <Button onClick={() => handleAction("fund")} disabled={fundEscrow.isPending} className="rounded-none font-mono bg-blue-600 hover:bg-blue-700 text-white">
              {fundEscrow.isPending ? "PROCESSING..." : "CONFIRM TRANSFER"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={activeModal === "confirm"} onOpenChange={(open) => !open && setActiveModal(null)}>
        <DialogContent className="rounded-none border-border bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-mono uppercase text-emerald-500 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5" /> Confirm Receipt
            </DialogTitle>
            <DialogDescription className="pt-4 text-base">
              By confirming receipt, you acknowledge that the material meets your specifications. Escrow funds will be released to the seller immediately. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-6">
            <Button variant="outline" onClick={() => setActiveModal(null)} className="rounded-none font-mono">CANCEL</Button>
            <Button onClick={() => handleAction("confirm")} disabled={confirmReceipt.isPending} className="rounded-none font-mono bg-emerald-600 hover:bg-emerald-700 text-white">
              {confirmReceipt.isPending ? "PROCESSING..." : "CONFIRM & RELEASE FUNDS"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={activeModal === "cancel"} onOpenChange={(open) => !open && setActiveModal(null)}>
        <DialogContent className="rounded-none border-border bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-mono uppercase text-destructive flex items-center gap-2">
              <XCircle className="w-5 h-5" /> Cancel Reservation
            </DialogTitle>
            <DialogDescription className="pt-4 text-base">
              Are you sure you want to cancel this reservation? The material will be released back to the market.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-6">
            <Button variant="outline" onClick={() => setActiveModal(null)} className="rounded-none font-mono">KEEP RESERVATION</Button>
            <Button variant="destructive" onClick={() => handleAction("cancel")} disabled={cancelAllocation.isPending} className="rounded-none font-mono">
              {cancelAllocation.isPending ? "PROCESSING..." : "CONFIRM CANCELLATION"}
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
              If the material is missing, damaged, or out of spec, raise a dispute. Escrow funds will be frozen while an administrator reviews the case.
            </DialogDescription>
          </DialogHeader>
          <div className="my-4 space-y-3">
            <Label htmlFor="reason" className="font-mono uppercase text-xs">Dispute Reason</Label>
            <Textarea 
              id="reason" 
              value={disputeReason} 
              onChange={(e) => setDisputeReason(e.target.value)} 
              placeholder="Provide detailed information about the issue..."
              className="rounded-none border-border bg-sidebar min-h-[100px]"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveModal(null)} className="rounded-none font-mono">CANCEL</Button>
            <Button variant="destructive" onClick={() => handleAction("dispute")} disabled={raiseDispute.isPending || !disputeReason} className="rounded-none font-mono">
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