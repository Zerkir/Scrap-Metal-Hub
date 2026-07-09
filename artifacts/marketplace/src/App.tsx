import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { dark } from '@clerk/themes';
import { Switch, Route, useLocation, Router as WouterRouter, Redirect } from 'wouter';
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import Home from "@/pages/home";
import SignInPage from "@/pages/sign-in";
import SignUpPage from "@/pages/sign-up";
import Onboarding from "@/pages/onboarding";

import BuyerDashboard from "@/pages/buyer/dashboard";
import NewDemand from "@/pages/buyer/new-demand";
import DemandDetail from "@/pages/buyer/demand-detail";
import BuyerAllocations from "@/pages/buyer/allocations";

import SellerDashboard from "@/pages/seller/dashboard";
import NewListing from "@/pages/seller/new-listing";
import ListingDetail from "@/pages/seller/listing-detail";

import AdminDashboard from "@/pages/admin/dashboard";
import AdminSellers from "@/pages/admin/sellers";
import AdminDisputes from "@/pages/admin/disputes";
import AdminMarket from "@/pages/admin/market";
import AdminLogin from "@/pages/admin/admin-login";

import NotFound from "@/pages/not-found";
import { useGetMe } from "@workspace/api-client-react";
import { ActiveRoleProvider, useActiveRole, type ActiveRole } from "@/contexts/ActiveRoleContext";
import { AdminModeProvider } from "@/contexts/AdminModeContext";
import { AdminGuard } from "@/components/admin/AdminGuard";

const queryClient = new QueryClient();

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

const clerkAppearance = {
  theme: dark,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "hsl(25 95% 53%)",
    colorForeground: "hsl(210 40% 98%)",
    colorMutedForeground: "hsl(215 20% 65%)",
    colorDanger: "hsl(0 84% 60%)",
    colorBackground: "hsl(222 24% 11%)",
    colorInput: "hsl(215 28% 17%)",
    colorInputForeground: "hsl(210 40% 98%)",
    colorNeutral: "hsl(215 28% 17%)",
    fontFamily: "Bricolage Grotesque, sans-serif",
    borderRadius: "0px",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[#161b22] border border-[#2d333b] w-[440px] max-w-full overflow-hidden",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-foreground font-semibold text-xl",
    headerSubtitle: "text-muted-foreground",
    socialButtonsBlockButtonText: "text-foreground font-medium",
    formFieldLabel: "text-foreground font-medium",
    footerActionLink: "text-primary hover:text-primary/90",
    footerActionText: "text-muted-foreground",
    dividerText: "text-muted-foreground",
    identityPreviewEditButton: "text-primary",
    formFieldSuccessText: "text-emerald-500",
    alertText: "text-foreground",
    logoBox: "mb-6 h-12 flex items-center justify-center",
    logoImage: "h-12 object-contain",
    socialButtonsBlockButton: "border border-input hover:bg-muted/50 transition-colors",
    formButtonPrimary: "bg-primary text-primary-foreground hover:bg-primary/90 rounded-none transition-colors",
    formFieldInput: "bg-input border-input text-foreground rounded-none",
    footerAction: "mt-6",
    dividerLine: "bg-border",
    alert: "bg-destructive/10 border border-destructive/20 text-destructive-foreground",
    otpCodeFieldInput: "bg-input border-input text-foreground rounded-none",
    formFieldRow: "mb-4",
    main: "mt-4",
  },
};

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

/**
 * Guards a route by checking:
 *   1. User is signed in (Clerk handles redirect to /sign-in if not).
 *   2. User has completed onboarding (has a DB role).
 *   3. The route's terminal (buyer or seller) matches the user's permanent
 *      DB role — role is a one-time onboarding choice, never user-switchable,
 *      so a buyer can never open /seller/* and vice versa. Mismatches are
 *      redirected to the user's own terminal, not just soft-hidden in the UI.
 */
function RoleGuard({
  component: Component,
  terminal,
}: {
  component: React.ComponentType;
  terminal: ActiveRole;
}) {
  const { data: user, isLoading } = useGetMe();
  const { activeRole, setActiveRole } = useActiveRole();

  // Active terminal always mirrors the user's permanent DB role — it is
  // never derived from the URL, so it can't be flipped by navigation.
  useEffect(() => {
    if (user?.role && (user.role === "buyer" || user.role === "seller") && activeRole !== user.role) {
      setActiveRole(user.role as ActiveRole);
    }
  }, [user?.role, activeRole, setActiveRole]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-muted-foreground font-mono">LOADING_USER_PROFILE...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-destructive font-mono">
        ERROR: NO_USER_DATA
      </div>
    );
  }

  // Must complete onboarding first.
  if (!user.role) return <Redirect to="/onboarding" />;

  // Locked to the terminal matching the DB role — redirect away from the
  // other terminal instead of rendering it.
  if (user.role !== terminal) return <Redirect to={`/${user.role}`} />;

  return <Component />;
}

function ProtectedRoute({
  component,
  terminal,
}: {
  component: React.ComponentType;
  terminal: ActiveRole;
}) {
  return (
    <>
      <Show when="signed-in">
        <RoleGuard component={component} terminal={terminal} />
      </Show>
      <Show when="signed-out">
        <Redirect to="/sign-in" />
      </Show>
    </>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ActiveRoleProvider>
        <AdminModeProvider>
          <ClerkQueryClientCacheInvalidator />
          <TooltipProvider>
            <Switch>
              <Route path="/" component={Home} />
              <Route path="/sign-in/*?" component={SignInPage} />
              <Route path="/sign-up/*?" component={SignUpPage} />

              <Route path="/onboarding">
                <Show when="signed-in"><Onboarding /></Show>
                <Show when="signed-out"><Redirect to="/sign-in" /></Show>
              </Route>

              {/* Buyer terminal — locked to users whose permanent DB role is "buyer" */}
              <Route path="/buyer" component={() => <ProtectedRoute component={BuyerDashboard} terminal="buyer" />} />
              <Route path="/buyer/demands/new" component={() => <ProtectedRoute component={NewDemand} terminal="buyer" />} />
              <Route path="/buyer/demands/:id" component={() => <ProtectedRoute component={DemandDetail} terminal="buyer" />} />
              <Route path="/buyer/allocations" component={() => <ProtectedRoute component={BuyerAllocations} terminal="buyer" />} />

              {/* Seller terminal — locked to users whose permanent DB role is "seller" */}
              <Route path="/seller" component={() => <ProtectedRoute component={SellerDashboard} terminal="seller" />} />
              <Route path="/seller/listings/new" component={() => <ProtectedRoute component={NewListing} terminal="seller" />} />
              <Route path="/seller/listings/:id" component={() => <ProtectedRoute component={ListingDetail} terminal="seller" />} />

              {/* Founder-only admin — hidden, unlinked, gated by a separate
                  email-OTP session, never by Clerk. */}
              <Route path="/admin-login" component={AdminLogin} />
              <Route path="/admin" component={() => <AdminGuard component={AdminDashboard} />} />
              <Route path="/admin/market" component={() => <AdminGuard component={AdminMarket} />} />
              <Route path="/admin/sellers" component={() => <AdminGuard component={AdminSellers} />} />
              <Route path="/admin/disputes" component={() => <AdminGuard component={AdminDisputes} />} />

              <Route component={NotFound} />
            </Switch>
            <Toaster />
          </TooltipProvider>
        </AdminModeProvider>
        </ActiveRoleProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
