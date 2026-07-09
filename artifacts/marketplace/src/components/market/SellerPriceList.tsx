import { useExportListings } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency, formatWeight, formatDate } from "@/lib/format";
import { List } from "lucide-react";

/**
 * Full seller price visibility — an on-screen, sortable-by-price list of every
 * open listing (with seller identity) for a material, not just an anonymized
 * chart. Buyer-only: sellers must never see this (it's the same data backing
 * the CSV export, just visible without a download).
 */
export function SellerPriceList({ material, grade }: { material: string; grade: string }) {
  const { data, isLoading } = useExportListings({ material });
  const rows = (data ?? [])
    .filter((l) => l.grade === grade)
    .slice()
    .sort((a, b) => a.askPricePerTon - b.askPricePerTon);

  return (
    <Card className="rounded-none border-border bg-card">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-3 text-muted-foreground">
          <List className="h-4 w-4" />
          <span className="font-mono text-xs uppercase tracking-wider">
            Seller Listings — {material} ({grade})
          </span>
        </div>
        {isLoading ? (
          <div className="h-40 bg-sidebar/30 animate-pulse" />
        ) : rows.length === 0 ? (
          <div className="h-24 flex items-center justify-center text-xs text-muted-foreground font-mono text-center px-4">
            NO OPEN LISTINGS FOR THIS MATERIAL/GRADE
          </div>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full font-mono text-xs">
              <thead className="sticky top-0 bg-card">
                <tr className="text-left text-muted-foreground uppercase border-b border-border">
                  <th className="pb-2 pr-2">Seller</th>
                  <th className="pb-2 pr-2 text-right">Ask Price/MT</th>
                  <th className="pb-2 pr-2 text-right">Available</th>
                  <th className="pb-2 text-right">Valid Til</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id} className="border-b border-border/50 last:border-0">
                    <td className="py-2 pr-2 truncate max-w-[9rem]">{l.sellerName}</td>
                    <td className="py-2 pr-2 text-right text-primary">{formatCurrency(l.askPricePerTon)}</td>
                    <td className="py-2 pr-2 text-right">{formatWeight(l.remainingQuantityTons)}</td>
                    <td className="py-2 text-right">{formatDate(l.availableUntil)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
