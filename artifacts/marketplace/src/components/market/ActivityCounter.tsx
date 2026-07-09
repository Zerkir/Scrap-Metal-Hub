import { useGetMarketActivity, getGetMarketActivityQueryKey } from "@workspace/api-client-react";
import { Users } from "lucide-react";

/**
 * Anonymized counter — shows only a count of the other side's active
 * participants for a material. Never exposes identities.
 */
export function ActivityCounter({
  material,
  side,
  label,
}: {
  material: string;
  side: "buyers" | "sellers";
  label: string;
}) {
  const { data, isLoading } = useGetMarketActivity(
    { material, side },
    { query: { enabled: material.trim().length > 0, queryKey: getGetMarketActivityQueryKey({ material, side }) } },
  );

  if (!material.trim()) return null;

  return (
    <div className="flex items-center gap-2 px-3 py-2 border border-border bg-sidebar/30 font-mono text-xs">
      <Users className="h-3.5 w-3.5 text-primary shrink-0" />
      {isLoading ? (
        <span className="text-muted-foreground">Scanning market...</span>
      ) : (
        <span className="text-muted-foreground">
          <span className="text-primary font-semibold">{data?.count ?? 0}</span> {label}
        </span>
      )}
    </div>
  );
}
