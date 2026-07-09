import { useState, useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { LineChart } from "lucide-react";
import { PriceDistributionChart } from "@/components/market/PriceDistributionChart";
import { PriceTrendChart } from "@/components/market/PriceTrendChart";
import { PriceAlertPanel } from "@/components/market/PriceAlertPanel";
import { SellerPriceList } from "@/components/market/SellerPriceList";
import { ActivityCounter } from "@/components/market/ActivityCounter";

interface MaterialGrade {
  material: string;
  grade: string;
}

/**
 * Top-level market intelligence for the buyer terminal — covers price
 * distribution/skew, full seller price visibility, historical trend, buyer
 * competition density, and alert thresholds for a chosen material+grade.
 * Scoped to a material+grade (these metrics are meaningless without one), so
 * the selector defaults to the buyer's own open demands.
 */
export function MarketIntelligencePanel({
  options,
  isLoading,
}: {
  options: MaterialGrade[];
  isLoading?: boolean;
}) {
  const uniqueOptions = useMemo(() => {
    const seen = new Set<string>();
    return options.filter((o) => {
      const key = `${o.material}::${o.grade}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [options]);

  const [selected, setSelected] = useState<string>(
    uniqueOptions[0] ? `${uniqueOptions[0].material}::${uniqueOptions[0].grade}` : "",
  );
  const current = uniqueOptions.find((o) => `${o.material}::${o.grade}` === selected) ?? uniqueOptions[0];

  return (
    <div className="space-y-4 mb-8">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <LineChart className="h-5 w-5 text-primary" /> Market Intelligence
        </h2>
        {uniqueOptions.length > 0 && (
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="rounded-none border border-border bg-sidebar font-mono text-xs uppercase tracking-wider h-9 px-3"
          >
            {uniqueOptions.map((o) => (
              <option key={`${o.material}::${o.grade}`} value={`${o.material}::${o.grade}`}>
                {o.material} — {o.grade}
              </option>
            ))}
          </select>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="rounded-none border-border bg-sidebar/30 animate-pulse h-40" />
          ))}
        </div>
      ) : !current ? (
        <Card className="rounded-none border-border bg-sidebar/30 border-dashed">
          <CardContent className="p-8 text-center flex flex-col items-center">
            <LineChart className="h-8 w-8 text-muted-foreground mb-3" />
            <p className="text-muted-foreground mb-2">No market intelligence yet.</p>
            <p className="text-xs text-muted-foreground font-mono">
              POST A DEMAND TO UNLOCK PRICE DISTRIBUTION, TRENDS, AND ALERTS FOR THAT MATERIAL/GRADE
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <ActivityCounter
            material={current.material}
            side="buyers"
            label={`other buyers also competing for ${current.material}`}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <PriceDistributionChart material={current.material} grade={current.grade} />
            <SellerPriceList material={current.material} grade={current.grade} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <PriceTrendChart material={current.material} grade={current.grade} />
            <PriceAlertPanel material={current.material} grade={current.grade} />
          </div>
        </>
      )}
    </div>
  );
}
