import { useAdminGetMarketOverview } from "@workspace/api-client-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { useAdminMode } from "@/contexts/AdminModeContext";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatWeight, formatDate } from "@/lib/format";

export default function AdminMarket() {
  const { mode } = useAdminMode();
  const { data, isLoading } = useAdminGetMarketOverview({ mode });

  return (
    <AppLayout title="Live Market Overview">
      <div className="mb-6 flex items-center gap-2">
        <span className="font-mono text-xs uppercase text-muted-foreground">Viewing as:</span>
        <Badge variant="outline" className="rounded-none font-mono uppercase">{mode} view</Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div>
          <h3 className="font-mono text-xs uppercase text-muted-foreground mb-3">Listings (Supply)</h3>
          <div className="bg-card border border-border rounded-none overflow-hidden">
            <Table>
              <TableHeader className="bg-sidebar/50">
                <TableRow className="border-border">
                  <TableHead className="font-mono text-xs uppercase text-muted-foreground">Seller</TableHead>
                  <TableHead className="font-mono text-xs uppercase text-muted-foreground">Material</TableHead>
                  <TableHead className="font-mono text-xs uppercase text-muted-foreground text-right">Qty</TableHead>
                  <TableHead className="font-mono text-xs uppercase text-muted-foreground text-right">Ask</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={4} className="text-center py-8 font-mono text-muted-foreground">LOADING...</TableCell></TableRow>
                ) : data?.listings.length ? (
                  data.listings.map((l) => (
                    <TableRow key={l.id} className="border-border">
                      <TableCell className="font-mono text-xs">{l.sellerName ?? "REDACTED"}</TableCell>
                      <TableCell className="text-sm">{l.material} <span className="text-muted-foreground">({l.grade})</span></TableCell>
                      <TableCell className="text-right font-mono text-sm">{formatWeight(l.remainingQuantityTons)}</TableCell>
                      <TableCell className="text-right font-mono text-sm">{formatCurrency(l.askPricePerTon)}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">No listings.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        <div>
          <h3 className="font-mono text-xs uppercase text-muted-foreground mb-3">Demands (Buyer Interest)</h3>
          <div className="bg-card border border-border rounded-none overflow-hidden">
            <Table>
              <TableHeader className="bg-sidebar/50">
                <TableRow className="border-border">
                  <TableHead className="font-mono text-xs uppercase text-muted-foreground">Buyer</TableHead>
                  <TableHead className="font-mono text-xs uppercase text-muted-foreground">Material</TableHead>
                  <TableHead className="font-mono text-xs uppercase text-muted-foreground text-right">Qty</TableHead>
                  <TableHead className="font-mono text-xs uppercase text-muted-foreground text-right">Price Range</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={4} className="text-center py-8 font-mono text-muted-foreground">LOADING...</TableCell></TableRow>
                ) : data?.demands.length ? (
                  data.demands.map((d) => (
                    <TableRow key={d.id} className="border-border">
                      <TableCell className="font-mono text-xs">{d.buyerName ?? "REDACTED"}</TableCell>
                      <TableCell className="text-sm">{d.material} <span className="text-muted-foreground">({d.grade})</span></TableCell>
                      <TableCell className="text-right font-mono text-sm">{formatWeight(d.remainingQuantityTons)}</TableCell>
                      <TableCell className="text-right font-mono text-sm">{formatCurrency(d.minPricePerTon)}–{formatCurrency(d.maxPricePerTon)}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">No demands.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
