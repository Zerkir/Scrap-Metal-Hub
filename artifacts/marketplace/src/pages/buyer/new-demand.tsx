import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useLocation } from "wouter";
import { useCreateDemand, getGetMyDemandsQueryKey, getGetMyBuyerSummaryQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const formSchema = z.object({
  material: z.string().min(2, "Material name is required"),
  grade: z.string().min(1, "Grade is required"),
  quantityNeededTons: z.coerce.number().min(1, "Must request at least 1 MT"),
  minPricePerTon: z.coerce.number().min(1, "Must be greater than 0"),
  maxPricePerTon: z.coerce.number().min(1, "Must be greater than 0"),
}).refine(data => data.maxPricePerTon >= data.minPricePerTon, {
  message: "Max price must be greater than or equal to min price",
  path: ["maxPricePerTon"],
});

export default function NewDemand() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createDemand = useCreateDemand();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      material: "",
      grade: "",
      quantityNeededTons: 10,
      minPricePerTon: 1000,
      maxPricePerTon: 2000,
    },
  });

  function onSubmit(values: z.infer<typeof formSchema>) {
    createDemand.mutate({ data: values }, {
      onSuccess: (demand) => {
        toast({
          title: "Demand Created",
          description: `Demand for ${demand.quantityNeededTons}MT of ${demand.material} posted.`,
        });
        queryClient.invalidateQueries({ queryKey: getGetMyDemandsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMyBuyerSummaryQueryKey() });
        setLocation(`/buyer/demands/${demand.id}`);
      },
      onError: (error) => {
        toast({
          title: "Failed to create demand",
          description: error instanceof Error ? error.message : "Unknown error occurred",
          variant: "destructive",
        });
      }
    });
  }

  return (
    <AppLayout title="Post New Demand">
      <div className="max-w-2xl mx-auto">
        <Button 
          variant="ghost" 
          onClick={() => setLocation("/buyer")} 
          className="mb-6 rounded-none font-mono text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Dashboard
        </Button>

        <Card className="rounded-none border-border bg-card">
          <CardHeader className="border-b border-border bg-sidebar/30 pb-6">
            <CardTitle className="text-2xl font-mono uppercase tracking-tight">Demand Specifications</CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="material"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Material Type</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Copper Wire, Steel Rebar" className="rounded-none bg-sidebar" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="grade"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Grade</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. #1, HMS 500" className="rounded-none bg-sidebar" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="quantityNeededTons"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Quantity Needed (Metric Tons)</FormLabel>
                      <FormControl>
                        <Input type="number" min="1" step="0.1" className="rounded-none bg-sidebar font-mono" {...field} />
                      </FormControl>
                      <FormDescription>Minimum 1 MT</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4 border border-border bg-sidebar/20">
                  <FormField
                    control={form.control}
                    name="minPricePerTon"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Min Price (₹/MT)</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <span className="absolute left-3 top-2.5 text-muted-foreground font-mono">₹</span>
                            <Input type="number" min="1" step="0.01" className="rounded-none bg-sidebar font-mono pl-7" {...field} />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="maxPricePerTon"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Max Price (₹/MT)</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <span className="absolute left-3 top-2.5 text-muted-foreground font-mono">₹</span>
                            <Input type="number" min="1" step="0.01" className="rounded-none bg-sidebar font-mono pl-7" {...field} />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="pt-4 border-t border-border flex justify-end">
                  <Button 
                    type="submit" 
                    size="lg"
                    disabled={createDemand.isPending}
                    className="rounded-none font-mono uppercase tracking-wider h-12 px-8"
                  >
                    {createDemand.isPending ? "BROADCASTING..." : "BROADCAST DEMAND"}
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
