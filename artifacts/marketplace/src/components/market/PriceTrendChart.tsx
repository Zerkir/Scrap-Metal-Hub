import { useGetPriceTrend } from "@workspace/api-client-react";
import { LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency, formatDate } from "@/lib/format";
import { LineChart as LineChartIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

const RANGES = [30, 60, 90];

export function PriceTrendChart({ material, grade }: { material: string; grade: string }) {
  const [days, setDays] = useState(30);
  const { data, isLoading } = useGetPriceTrend({ material, grade, days });

  const points = (data ?? []).map((p) => ({ date: formatDate(p.date), avgPricePerTon: p.avgPricePerTon }));

  return (
    <Card className="rounded-none border-border bg-card">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-muted-foreground">
            <LineChartIcon className="h-4 w-4" />
            <span className="font-mono text-xs uppercase tracking-wider">Historical Price Trend (Real Allocations)</span>
          </div>
          <div className="flex gap-1">
            {RANGES.map((r) => (
              <Button
                key={r}
                size="sm"
                variant={days === r ? "default" : "outline"}
                onClick={() => setDays(r)}
                className="h-6 px-2 rounded-none font-mono text-[10px]"
              >
                {r}D
              </Button>
            ))}
          </div>
        </div>
        {isLoading ? (
          <div className="h-40 bg-sidebar/30 animate-pulse" />
        ) : points.length === 0 ? (
          <div className="h-24 flex items-center justify-center text-xs text-muted-foreground font-mono text-center px-4">
            NO COMPLETED TRANSACTIONS YET — TREND WILL POPULATE AS ALLOCATIONS COMPLETE
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={points}>
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} width={40} />
              <Tooltip formatter={(v: number) => formatCurrency(v)} />
              <Line type="monotone" dataKey="avgPricePerTon" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
