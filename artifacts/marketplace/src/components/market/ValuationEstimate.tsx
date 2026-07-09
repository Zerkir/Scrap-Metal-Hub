import { useGetPriceEstimate, getGetPriceEstimateQueryKey } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { TrendingUp, AlertCircle } from "lucide-react";

/**
 * Live reference-price valuation while creating a listing. Always sourced
 * from the price-terminal's reference config — never another seller's
 * actual ask price.
 */
export function ValuationEstimate({
  material,
  grade,
  quantityTons,
}: {
  material: string;
  grade: string;
  quantityTons: number;
}) {
  const enabled = material.trim().length > 1 && grade.trim().length > 0 && quantityTons > 0;

  const { data, isLoading, isError } = useGetPriceEstimate(
    { material, grade, quantityTons },
    { query: { enabled, retry: false, queryKey: getGetPriceEstimateQueryKey({ material, grade, quantityTons }) } },
  );

  if (!enabled) return null;

  return (
    <Card className="rounded-none border-primary/30 bg-primary/5">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-2 text-primary">
          <TrendingUp className="h-4 w-4" />
          <span className="font-mono text-xs uppercase tracking-wider">Reference Valuation Estimate</span>
        </div>
        {isLoading ? (
          <div className="h-6 w-40 bg-sidebar/50 animate-pulse" />
        ) : isError || !data ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
            <AlertCircle className="h-3.5 w-3.5" /> No reference pricing available for this material yet
          </div>
        ) : (
          <div>
            <div className="font-mono text-2xl font-bold">
              {formatCurrency(data.estimatedTotalValue)}
              <span className="text-sm font-normal text-muted-foreground ml-2">
                @ {formatCurrency(data.estimatedRatePerTon)}/MT
              </span>
            </div>
            <div className="text-[10px] text-muted-foreground font-mono mt-1 uppercase">
              Source: {data.source} — not another seller's price
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
