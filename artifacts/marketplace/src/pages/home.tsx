import { Show, useClerk } from "@clerk/react";
import { Redirect, Link } from "wouter";
import { useGetMe } from "@workspace/api-client-react";
import { useActiveRole } from "@/contexts/ActiveRoleContext";
import { Button } from "@/components/ui/button";
import { ArrowRight, Factory, Scale } from "lucide-react";

export default function Home() {
  return (
    <>
      <Show when="signed-in">
        <SignedUserRedirect />
      </Show>
      <Show when="signed-out">
        <LandingPage />
      </Show>
    </>
  );
}

function SignedUserRedirect() {
  const { data: user, isLoading } = useGetMe();
  const { activeRole } = useActiveRole();

  if (isLoading) {
    return <div className="min-h-[100dvh] bg-background flex items-center justify-center text-muted-foreground font-mono">LOADING_SESSION...</div>;
  }

  // Prefer the in-session active terminal so the logo link returns you
  // to where you already were. Fall back to the DB role on cold load.
  const role = activeRole ?? user?.role;
  const redirectUrl =
    role === "buyer" ? "/buyer"
    : role === "seller" ? "/seller"
    : role === "admin" ? "/admin"
    : !user?.role ? "/onboarding"
    : "/";

  return <Redirect to={redirectUrl} />;
}

function LandingPage() {
  return (
    <div className="min-h-[100dvh] bg-background text-foreground flex flex-col font-sans selection:bg-primary/30">
      <header className="border-b border-border bg-sidebar/50 backdrop-blur-md sticky top-0 z-50">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/logo.svg`} alt="MetalX Logo" className="h-8 w-8" />
            <span className="font-bold text-xl tracking-tight">MetalX</span>
          </div>
          <nav className="flex items-center gap-4">
            <Link href="/sign-in" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              Sign In
            </Link>
            <Link href="/sign-up" className="text-sm font-medium bg-primary text-primary-foreground px-4 py-2 hover:bg-primary/90 transition-colors uppercase tracking-wider font-mono">
              Get Started
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center">
        {/* Hero Section */}
        <section className="w-full max-w-5xl mx-auto px-4 py-24 md:py-32 flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 mb-8 border border-primary/30 bg-primary/10 text-primary font-mono text-xs uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            B2B Scrap Metal Trading Platform
          </div>
          
          <h1 className="text-5xl md:text-7xl font-bold tracking-tighter mb-6 leading-[1.1] max-w-4xl">
            The Industrial Command Center for <span className="text-primary">Raw Materials.</span>
          </h1>
          
          <p className="text-xl md:text-2xl text-muted-foreground max-w-2xl mb-12 font-light">
            Trade bulk tonnage deals with institutional confidence. Real-time matching, escrow protection, and verified counterparties.
          </p>
          
          <div className="flex flex-col sm:flex-row gap-4 w-full justify-center max-w-md">
            <Link href="/sign-up" className="flex-1">
              <Button size="lg" className="w-full h-14 text-base font-mono uppercase tracking-wider bg-primary hover:bg-primary/90 text-primary-foreground">
                Open Terminal <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <Link href="/sign-in" className="flex-1">
              <Button size="lg" variant="outline" className="w-full h-14 text-base font-mono uppercase tracking-wider border-border hover:bg-sidebar">
                Sign In
              </Button>
            </Link>
          </div>
        </section>

        {/* Features / Value Prop */}
        <section className="w-full border-t border-border bg-sidebar/30 py-24">
          <div className="max-w-5xl mx-auto px-4 grid grid-cols-1 md:grid-cols-2 gap-12">
            <div className="bg-card border border-border p-8 hover:border-primary/50 transition-colors group">
              <Factory className="h-10 w-10 text-primary mb-6 group-hover:scale-110 transition-transform" />
              <h3 className="text-2xl font-bold mb-3 font-sans">For Sellers</h3>
              <p className="text-muted-foreground leading-relaxed">
                List bulk materials, manage allocations, and secure payments through our integrated escrow system. Build your reputation as a reliable institutional supplier.
              </p>
            </div>
            
            <div className="bg-card border border-border p-8 hover:border-primary/50 transition-colors group">
              <Scale className="h-10 w-10 text-primary mb-6 group-hover:scale-110 transition-transform" />
              <h3 className="text-2xl font-bold mb-3 font-sans">For Buyers</h3>
              <p className="text-muted-foreground leading-relaxed">
                Post demands and get matched with verified sellers. Execute trades confidently with dispute resolution and strict delivery SLAs.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-8 text-center text-muted-foreground font-mono text-xs uppercase tracking-wider">
        <p>&copy; {new Date().getFullYear()} MetalX Trading Systems. All rights reserved.</p>
      </footer>
    </div>
  );
}
