import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useLocation } from "wouter";
import { useCreateListing, getGetMyListingsQueryKey, getGetMySellerSummaryQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { addDays, format } from "date-fns";
import { ValuationEstimate } from "@/components/market/ValuationEstimate";
import { ActivityCounter } from "@/components/market/ActivityCounter";
import { GradeGuide } from "@/components/market/GradeGuide";
import { useWatch } from "react-hook-form";

const formSchema = z.object({
  material: z.string().min(2, "Material name is required"),
  grade: z.string().min(1, "Grade is required"),
  quantityTons: z.coerce.number().min(1, "Must list at least 1 MT"),
  askPricePerTon: z.coerce.number().min(1, "Must be greater than 0"),
  availableUntil: z.string().min(1, "Date is required"),
});

export default function NewListing() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createListing = useCreateListing();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      material: "",
      grade: "",
      quantityTons: 10,
      askPricePerTon: 1500,
      availableUntil: format(addDays(new Date(), 30), "yyyy-MM-dd'T'HH:mm"),
    },
  });

  const watchedMaterial = useWatch({ control: form.control, name: "material" });
  const watchedGrade = useWatch({ control: form.control, name: "grade" });
  const watchedQuantity = useWatch({ control: form.control, name: "quantityTons" });

  function onSubmit(values: z.infer<typeof formSchema>) {
    createListing.mutate({ data: { ...values, availableUntil: new Date(values.availableUntil).toISOString() } }, {
      onSuccess: (listing) => {
        toast({
          title: "Listing Created",
          description: `Inventory of ${listing.quantityTons}MT of ${listing.material} posted.`,
        });
        queryClient.invalidateQueries({ queryKey: getGetMyListingsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMySellerSummaryQueryKey() });
        setLocation(`/seller/listings/${listing.id}`);
      },
      onError: (error) => {
        toast({
          title: "Failed to create listing",
          description: error instanceof Error ? error.message : "Unknown error occurred",
          variant: "destructive",
        });
      }
    });
  }

  return (
    <AppLayout title="Add Inventory">
      <div className="max-w-2xl mx-auto">
        <Button 
          variant="ghost" 
          onClick={() => setLocation("/seller")} 
          className="mb-6 rounded-none font-mono text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Dashboard
        </Button>

        <Card className="rounded-none border-border bg-card">
          <CardHeader className="border-b border-border bg-sidebar/30 pb-6">
            <CardTitle className="text-2xl font-mono uppercase tracking-tight">Material Specifications</CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <GradeGuide />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="material"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Material Type</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Aluminum Scrap, Iron Ore" className="rounded-none bg-sidebar" {...field} />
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
                          <Input placeholder="e.g. 6063, Fe 62%" className="rounded-none bg-sidebar" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4 border border-border bg-sidebar/20">
                  <FormField
                    control={form.control}
                    name="quantityTons"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Quantity Available (MT)</FormLabel>
                        <FormControl>
                          <Input type="number" min="1" step="0.1" className="rounded-none bg-sidebar font-mono" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="askPricePerTon"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Asking Price (₹/MT)</FormLabel>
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

                <ValuationEstimate material={watchedMaterial ?? ""} grade={watchedGrade ?? ""} quantityTons={watchedQuantity ?? 0} />
                <ActivityCounter material={watchedMaterial ?? ""} side="buyers" label="buyers currently active for this material near you" />

                <FormField
                  control={form.control}
                  name="availableUntil"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Availability Deadline</FormLabel>
                      <FormControl>
                        <Input type="datetime-local" className="rounded-none bg-sidebar font-mono block" {...field} />
                      </FormControl>
                      <FormDescription>Listing will automatically close after this date</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="pt-4 border-t border-border flex justify-end">
                  <Button 
                    type="submit" 
                    size="lg"
                    disabled={createListing.isPending}
                    className="rounded-none font-mono uppercase tracking-wider h-12 px-8"
                  >
                    {createListing.isPending ? "INITIALIZING..." : "PUBLISH INVENTORY"}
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
