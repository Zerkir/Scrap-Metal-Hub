export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background">
      <Card className="w-full max-w-md mx-4 rounded-none border-border">
        <CardContent className="pt-6 text-center">
          <div className="flex justify-center mb-4">
            <AlertCircle className="h-12 w-12 text-destructive" />
          </div>
          <h1 className="text-2xl font-bold font-mono tracking-tighter mb-2">404 NOT_FOUND</h1>
          <p className="text-muted-foreground text-sm font-mono mb-6">
            The requested sector could not be located in the system.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";
