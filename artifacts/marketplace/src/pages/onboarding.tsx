import { useState } from "react";
import { useLocation } from "wouter";
import { useGetMe, useUpdateMe } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Factory, Truck, CheckCircle2 } from "lucide-react";

export default function Onboarding() {
  const [, setLocation] = useLocation();
  const { data: user, isLoading } = useGetMe();
  const updateMe = useUpdateMe();
  
  const [selectedRole, setSelectedRole] = useState<"buyer" | "seller" | null>(null);

  if (isLoading) {
    return <div className="min-h-screen bg-background flex items-center justify-center font-mono text-muted-foreground">LOADING_PROFILE...</div>;
  }

  // If already has role, shouldn't be here, but let's handle gracefully
  if (user?.role) {
    setLocation(`/${user.role}`);
    return null;
  }

  const handleComplete = () => {
    if (!selectedRole) return;
    
    updateMe.mutate({ data: { role: selectedRole } }, {
      onSuccess: () => {
        setLocation(`/${selectedRole}`);
      }
    });
  };

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center p-4">
      <div className="max-w-3xl w-full text-center mb-12">
        <h1 className="text-4xl font-bold tracking-tight mb-4">Initialize Your Account</h1>
        <p className="text-muted-foreground text-lg">Select your primary trading operation on MetalX.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl mb-12">
        <Card 
          className={`cursor-pointer transition-all duration-200 border-2 rounded-none ${selectedRole === "buyer" ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"}`}
          onClick={() => setSelectedRole("buyer")}
        >
          <CardHeader className="text-center pb-2">
            <div className="mx-auto bg-sidebar w-16 h-16 flex items-center justify-center rounded-full mb-4 border border-border">
              <Factory className={`w-8 h-8 ${selectedRole === "buyer" ? "text-primary" : "text-muted-foreground"}`} />
            </div>
            <CardTitle className="text-2xl">I'm a Buyer</CardTitle>
            <CardDescription className="text-base pt-2">
              Procure raw materials, post demands, and secure allocations from verified suppliers.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center pt-4">
            <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${selectedRole === "buyer" ? "border-primary" : "border-muted-foreground"}`}>
              {selectedRole === "buyer" && <CheckCircle2 className="w-4 h-4 text-primary" />}
            </div>
          </CardContent>
        </Card>

        <Card 
          className={`cursor-pointer transition-all duration-200 border-2 rounded-none ${selectedRole === "seller" ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"}`}
          onClick={() => setSelectedRole("seller")}
        >
          <CardHeader className="text-center pb-2">
            <div className="mx-auto bg-sidebar w-16 h-16 flex items-center justify-center rounded-full mb-4 border border-border">
              <Truck className={`w-8 h-8 ${selectedRole === "seller" ? "text-primary" : "text-muted-foreground"}`} />
            </div>
            <CardTitle className="text-2xl">I'm a Seller</CardTitle>
            <CardDescription className="text-base pt-2">
              List bulk materials, manage inventory, and fulfill demands with guaranteed escrow payments.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center pt-4">
            <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${selectedRole === "seller" ? "border-primary" : "border-muted-foreground"}`}>
              {selectedRole === "seller" && <CheckCircle2 className="w-4 h-4 text-primary" />}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="w-full max-w-md">
        <Button 
          size="lg" 
          className="w-full h-14 font-mono uppercase tracking-wider text-lg"
          disabled={!selectedRole || updateMe.isPending}
          onClick={handleComplete}
        >
          {updateMe.isPending ? "INITIALIZING..." : "COMPLETE SETUP"}
        </Button>
      </div>
    </div>
  );
}
