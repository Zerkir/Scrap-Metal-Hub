import { useState } from "react";
import { useGetMyPriceAlerts, useCreatePriceAlert, useDeletePriceAlert, getGetMyPriceAlertsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/format";
import { BellRing, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export function PriceAlertPanel({ material, grade }: { material: string; grade: string }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: alerts } = useGetMyPriceAlerts();
  const createAlert = useCreatePriceAlert();
  const deleteAlert = useDeletePriceAlert();
  const [target, setTarget] = useState<number>(0);

  const relevantAlerts = (alerts ?? []).filter((a) => a.material === material && a.grade === grade);

  const handleCreate = () => {
    if (target <= 0) return;
    createAlert.mutate(
      { data: { material, grade, targetPricePerTon: target } },
      {
        onSuccess: () => {
          toast({ title: "Price alert set", description: `You'll be notified when ${material} (${grade}) crosses ₹${target}/ton.` });
          setTarget(0);
          queryClient.invalidateQueries({ queryKey: getGetMyPriceAlertsQueryKey() });
        },
      },
    );
  };

  const handleDelete = (id: number) => {
    deleteAlert.mutate({ id }, { onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetMyPriceAlertsQueryKey() }) });
  };

  return (
    <Card className="rounded-none border-border bg-card">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-3 text-muted-foreground">
          <BellRing className="h-4 w-4" />
          <span className="font-mono text-xs uppercase tracking-wider">Price Alert</span>
        </div>

        {relevantAlerts.length > 0 && (
          <div className="space-y-2 mb-3">
            {relevantAlerts.map((a) => (
              <div key={a.id} className="flex items-center justify-between border border-border bg-sidebar/30 px-3 py-2 font-mono text-xs">
                <span>
                  Target: {formatCurrency(a.targetPricePerTon)}/ton{" "}
                  <Badge variant="outline" className="ml-2 rounded-none text-[10px]">{a.triggered ? "TRIGGERED" : "ACTIVE"}</Badge>
                </span>
                <Button variant="ghost" size="sm" onClick={() => handleDelete(a.id)} className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <Input
            type="number"
            placeholder="Target price per ton"
            value={target || ""}
            onChange={(e) => setTarget(Number(e.target.value))}
            className="rounded-none bg-sidebar font-mono h-9"
          />
          <Button onClick={handleCreate} disabled={createAlert.isPending || target <= 0} className="rounded-none font-mono text-xs uppercase h-9 shrink-0">
            Set Alert
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
