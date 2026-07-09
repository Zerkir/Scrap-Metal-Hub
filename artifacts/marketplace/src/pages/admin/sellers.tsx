import { useState } from "react";
import { 
  useAdminListSellers, 
  useAdminToggleBlacklist,
  getAdminListSellersQueryKey,
  getAdminGetSummaryQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/format";
import { UserX, UserCheck, AlertTriangle } from "lucide-react";

export default function AdminSellers() {
  const { data: sellers, isLoading } = useAdminListSellers();
  const toggleBlacklist = useAdminToggleBlacklist();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const [processingId, setProcessingId] = useState<number | null>(null);

  const handleToggle = (id: number, currentStatus: boolean) => {
    setProcessingId(id);
    toggleBlacklist.mutate({ id, data: { blacklisted: !currentStatus } }, {
      onSuccess: () => {
        toast({ title: "Status Updated", description: `Seller ${!currentStatus ? 'blacklisted' : 'reinstated'} successfully.` });
        
        // Use setQueryData to patch cache without cascade
        queryClient.setQueryData(getAdminListSellersQueryKey(), (old: any) => 
          old ? old.map((s: any) => s.id === id ? { ...s, blacklisted: !currentStatus } : s) : old
        );
        queryClient.invalidateQueries({ queryKey: getAdminGetSummaryQueryKey() });
        setProcessingId(null);
      },
      onError: (e) => {
        toast({ title: "Update Failed", description: e instanceof Error ? e.message : "Unknown error", variant: "destructive" });
        setProcessingId(null);
      }
    });
  };

  return (
    <AppLayout title="Seller Directory">
      <div className="bg-card border border-border rounded-none overflow-hidden">
        <Table>
          <TableHeader className="bg-sidebar/50">
            <TableRow className="border-border">
              <TableHead className="font-mono text-xs uppercase text-muted-foreground w-16">ID</TableHead>
              <TableHead className="font-mono text-xs uppercase text-muted-foreground">Seller</TableHead>
              <TableHead className="font-mono text-xs uppercase text-muted-foreground text-center">Listings (Open/Total)</TableHead>
              <TableHead className="font-mono text-xs uppercase text-muted-foreground text-center">Missed Deliveries</TableHead>
              <TableHead className="font-mono text-xs uppercase text-muted-foreground">Joined</TableHead>
              <TableHead className="font-mono text-xs uppercase text-muted-foreground text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 font-mono text-muted-foreground">LOADING_DIRECTORY...</TableCell>
              </TableRow>
            ) : sellers && sellers.length > 0 ? (
              sellers.map(seller => (
                <TableRow key={seller.id} className={`border-border ${seller.blacklisted ? 'bg-destructive/5' : ''}`}>
                  <TableCell className="font-mono text-xs text-muted-foreground">{seller.id}</TableCell>
                  <TableCell>
                    <div className="font-medium flex items-center gap-2">
                      {seller.name}
                      {seller.blacklisted && <Badge variant="destructive" className="rounded-none text-[10px] px-1 py-0 h-4 uppercase font-mono">Blacklisted</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground font-mono mt-1">{seller.email}</div>
                  </TableCell>
                  <TableCell className="text-center font-mono text-sm">
                    {seller.openListings} <span className="text-muted-foreground">/ {seller.totalListings}</span>
                  </TableCell>
                  <TableCell className="text-center">
                    <span className={`font-mono text-sm ${seller.missedDeliveryCount > 2 ? 'text-destructive font-bold' : seller.missedDeliveryCount > 0 ? 'text-yellow-500' : ''}`}>
                      {seller.missedDeliveryCount}
                    </span>
                    {seller.missedDeliveryCount > 2 && !seller.blacklisted && (
                      <AlertTriangle className="inline-block w-4 h-4 ml-2 text-destructive" />
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{formatDate(seller.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    {seller.blacklisted ? (
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="rounded-none font-mono text-[10px] uppercase tracking-wider border-emerald-500 text-emerald-500 hover:bg-emerald-500/10"
                        onClick={() => handleToggle(seller.id, seller.blacklisted)}
                        disabled={processingId === seller.id}
                      >
                        {processingId === seller.id ? "..." : <><UserCheck className="w-3 h-3 mr-1" /> Reinstate</>}
                      </Button>
                    ) : (
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="rounded-none font-mono text-[10px] uppercase tracking-wider border-destructive text-destructive hover:bg-destructive/10"
                        onClick={() => handleToggle(seller.id, seller.blacklisted)}
                        disabled={processingId === seller.id}
                      >
                        {processingId === seller.id ? "..." : <><UserX className="w-3 h-3 mr-1" /> Blacklist</>}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No sellers found in the system.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </AppLayout>
  );
}