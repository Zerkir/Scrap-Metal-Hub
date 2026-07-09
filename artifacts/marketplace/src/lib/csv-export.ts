import type { Listing } from "@workspace/api-client-react";

/** Client-side CSV conversion + browser download for the bulk listings export. */
export function downloadListingsCsv(listings: Listing[]): void {
  const headers = ["id", "sellerName", "material", "grade", "quantityTons", "remainingQuantityTons", "askPricePerTon", "availableUntil", "status"];
  const rows = listings.map((l) =>
    headers.map((h) => String((l as unknown as Record<string, unknown>)[h] ?? "")).join(","),
  );
  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `listings-export-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
