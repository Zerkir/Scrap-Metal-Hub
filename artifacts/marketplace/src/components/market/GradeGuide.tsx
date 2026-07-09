import { Card, CardContent } from "@/components/ui/card";
import { BookOpen } from "lucide-react";

// Static reference guide shown while creating a listing. Pure frontend
// content — not sourced from any seller's data.
const GRADE_REFERENCE: { category: string; grades: { label: string; description: string }[] }[] = [
  {
    category: "Ferrous",
    grades: [
      { label: "HMS #1", description: "Clean steel scrap, min 1/4\" thick, no attachments" },
      { label: "HMS #2", description: "Mixed steel scrap, thinner gauge, minor attachments allowed" },
      { label: "Shredded", description: "Fragmented auto/appliance scrap, machine processed" },
      { label: "Fe 62%+", description: "High-grade iron ore / pellets, low impurity" },
    ],
  },
  {
    category: "Non-Ferrous",
    grades: [
      { label: "Cu Bare Bright", description: "Copper wire, min 96% pure, no coating or insulation" },
      { label: "Cu #1", description: "Clean copper tube/sheet, no coatings" },
      { label: "Al 6063", description: "Extruded aluminium, clean, single alloy" },
      { label: "Al Taint/Tabor", description: "Mixed aluminium alloys, some paint/coating allowed" },
    ],
  },
];

export function GradeGuide() {
  return (
    <Card className="rounded-none border-border bg-sidebar/20">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-3 text-muted-foreground">
          <BookOpen className="h-4 w-4" />
          <span className="font-mono text-xs uppercase tracking-wider">Grade Reference Guide</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {GRADE_REFERENCE.map((group) => (
            <div key={group.category}>
              <div className="font-mono text-[10px] uppercase text-primary tracking-wider mb-2">{group.category}</div>
              <ul className="space-y-1.5">
                {group.grades.map((g) => (
                  <li key={g.label} className="text-xs">
                    <span className="font-mono font-medium">{g.label}</span>
                    <span className="text-muted-foreground"> — {g.description}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
