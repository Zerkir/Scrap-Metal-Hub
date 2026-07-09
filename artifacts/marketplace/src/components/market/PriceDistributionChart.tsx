import { useGetPriceDistribution } from "@workspace/api-client-react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { BarChart3 } from "lucide-react";

export function PriceDistributionChart({ material, grade }: { material: string; grade: string }) {
  const { data, isLoading } = useGetPriceDistribution({ material, grade });

  const bars = (data?.prices ?? []).map((p, i) => ({ name: `#${i + 1}`, price: p }));

  return (
    <Card className="rounded-none border-border bg-card">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-3 text-muted-foreground">
          <BarChart3 className="h-4 w-4" />
          <span className="font-mono text-xs uppercase tracking-wider">Price Distribution — {material} ({grade})</span>
        </div>
        {isLoading ? (
          <div className="h-40 bg-sidebar/30 animate-pulse" />
        ) : !data || data.count === 0 ? (
          <div className="h-24 flex items-center justify-center text-xs text-muted-foreground font-mono">NO OPEN LISTINGS FOR THIS MATERIAL/GRADE</div>
        ) : (
          <>
            <div className="grid grid-cols-4 gap-2 mb-4 font-mono text-center">
              <div><div className="text-[10px] text-muted-foreground uppercase">Min</div><div className="text-sm">{formatCurrency(data.minPricePerTon)}</div></div>
              <div><div className="text-[10px] text-muted-foreground uppercase">Median</div><div className="text-sm">{formatCurrency(data.medianPricePerTon)}</div></div>
              <div><div className="text-[10px] text-muted-foreground uppercase">Avg</div><div className="text-sm">{formatCurrency(data.avgPricePerTon)}</div></div>
              <div><div className="text-[10px] text-muted-foreground uppercase">Max</div><div className="text-sm">{formatCurrency(data.maxPricePerTon)}</div></div>
            </div>
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={bars}>
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} width={40} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Bar dataKey="price" fill="hsl(var(--primary))" />
              </BarChart>
            </ResponsiveContainer>
          </>
        )}
      </CardContent>
    </Card>
  );
}
