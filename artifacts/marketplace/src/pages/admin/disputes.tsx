import { useState } from "react";
import { 
  useAdminListDisputes, 
  useAdminResolveDispute,
  getAdminListDisputesQueryKey,
  getAdminGetSummaryQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { formatCurrency, formatWeight, formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, CornerDownLeft, CornerDownRight, CheckCircle2, ShieldCheck } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle
} from "@/components/ui/dialog";

export default function AdminDisputes() {
  const { data: disputes, isLoading } = useAdminListDisputes();
  const resolveDispute = useAdminResolveDispute();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [resolutionAction, setResolutionAction] = useState<"release_to_seller" | "refund_to_buyer" | null>(null);

  const handleResolve = () => {
    if (!selectedId || !resolutionAction) return;

    resolveDispute.mutate({ id: selectedId, data: { action: resolutionAction } }, {
      onSuccess: () => {
        toast({ title: "Dispute Resolved", description: `Funds have been ${resolutionAction === 'release_to_seller' ? 'released to seller' : 'refunded to buyer'}.` });
        
        // Remove from list
        queryClient.setQueryData(getAdminListDisputesQueryKey(), (old: any) => 
          old ? old.filter((d: any) => d.id !== selectedId) : old
        );
        queryClient.invalidateQueries({ queryKey: getAdminGetSummaryQueryKey() });
        setSelectedId(null);
        setResolutionAction(null);
      },
      onError: (e) => {
        toast({ title: "Resolution Failed", description: e instanceof Error ? e.message : "Unknown error", variant: "destructive" });
      }
    });
  };

  return (
    <AppLayout title="Dispute Resolution Queue">
      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map(i => <div key={i} className="h-48 bg-sidebar/30 animate-pulse border border-border" />)}
        </div>
      ) : disputes && disputes.length > 0 ? (
        <div className="space-y-6">
          {disputes.map(dispute => (
            <Card key={dispute.id} className="rounded-none border-destructive/50 bg-card overflow-hidden">
              <div className="bg-destructive/10 border-b border-destructive/20 p-4 flex items-center gap-3">
                <AlertTriangle className="h-5 w-5 text-destructive" />
                <h3 className="font-mono uppercase font-bold text-destructive tracking-wider">Active Dispute / Alloc:{dispute.id}</h3>
                <span className="font-mono text-xs text-muted-foreground ml-auto">{formatDate(dispute.createdAt)}</span>
              </div>
              
              <CardContent className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-6">
                  <div>
                    <h4 className="text-xs font-mono uppercase text-muted-foreground mb-3">Trade Details</h4>
                    <div className="bg-sidebar border border-border p-3 space-y-2">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Material</span>
                        <span className="font-medium">{dispute.demand.material} (Grade {dispute.demand.grade})</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Quantity</span>
                        <span className="font-mono">{formatWeight(dispute.quantity)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Escrow Amount</span>
                        <span className="font-mono text-primary font-bold">{formatCurrency(dispute.escrowAmount)}</span>
                      </div>
                    </div>
                  </div>
                  
                  <div>
                    <h4 className="text-xs font-mono uppercase text-muted-foreground mb-3">Counterparties</h4>
                    <div className="bg-sidebar border border-border p-3 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground text-sm">Buyer</span>
                        <Badge variant="outline" className="rounded-none font-mono text-[10px]">{dispute.buyerName}</Badge>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground text-sm">Seller</span>
                        <Badge variant="outline" className="rounded-none font-mono text-[10px]">{dispute.sellerName}</Badge>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mb-8">
                  <h4 className="text-xs font-mono uppercase text-muted-foreground mb-3">Dispute Reason / Claim</h4>
                  <div className="bg-sidebar/50 border border-border p-4 text-sm text-foreground font-mono leading-relaxed whitespace-pre-wrap">
                    {dispute.disputeReason || "No reason provided."}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 border-t border-border pt-6">
                  <Button 
                    variant="outline" 
                    className="flex-1 rounded-none h-14 border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-500 font-mono tracking-wider"
                    onClick={() => { setSelectedId(dispute.id); setResolutionAction("release_to_seller"); }}
                  >
                    <CornerDownRight className="w-4 h-4 mr-2" /> Release to Seller
                  </Button>
                  <Button 
                    variant="outline" 
                    className="flex-1 rounded-none h-14 border-blue-500/50 hover:bg-blue-500/10 hover:text-blue-500 font-mono tracking-wider"
                    onClick={() => { setSelectedId(dispute.id); setResolutionAction("refund_to_buyer"); }}
                  >
                    <CornerDownLeft className="w-4 h-4 mr-2" /> Refund to Buyer
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="rounded-none border-border bg-sidebar/30 border-dashed">
          <CardContent className="p-16 text-center flex flex-col items-center">
            <CheckCircle2 className="h-12 w-12 text-emerald-500/50 mb-4" />
            <p className="text-lg font-medium text-muted-foreground font-mono uppercase tracking-widest">Queue Clear</p>
            <p className="text-sm text-muted-foreground mt-2">No active disputes require administrative resolution.</p>
          </CardContent>
        </Card>
      )}

      <Dialog open={selectedId !== null} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="rounded-none border-border bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-mono uppercase flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary" /> Confirm Resolution
            </DialogTitle>
            <DialogDescription className="pt-4 text-base">
              You are about to forcefully <span className="font-bold text-foreground">{resolutionAction === 'release_to_seller' ? 'RELEASE ESCROW TO SELLER' : 'REFUND ESCROW TO BUYER'}</span>. This action is final and will process the financial transfer immediately.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-6">
            <Button variant="outline" onClick={() => setSelectedId(null)} className="rounded-none font-mono">CANCEL</Button>
            <Button onClick={handleResolve} disabled={resolveDispute.isPending} className="rounded-none font-mono bg-primary text-primary-foreground">
              {resolveDispute.isPending ? "PROCESSING..." : "EXECUTE RESOLUTION"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}