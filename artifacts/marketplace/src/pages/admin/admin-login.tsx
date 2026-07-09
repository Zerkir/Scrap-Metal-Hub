import { useState } from "react";
import { useLocation } from "wouter";
import { useAdminAuthRequestOtp, useAdminAuthVerifyOtp } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { ShieldCheck } from "lucide-react";

// Hidden, unlinked founder-only admin login. Fully separate from Clerk:
// no Clerk provider, no user record, gated purely by ADMIN_EMAIL + emailed OTP.
export default function AdminLogin() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");

  const requestOtp = useAdminAuthRequestOtp();
  const verifyOtp = useAdminAuthVerifyOtp();

  const handleRequestOtp = (e: React.FormEvent) => {
    e.preventDefault();
    requestOtp.mutate(
      { data: { email } },
      {
        onSuccess: () => {
          setStep("code");
          toast({ title: "Code sent", description: "If that email is recognized, a code was sent." });
        },
        onError: (err) => {
          toast({ title: "Request failed", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
        },
      },
    );
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    verifyOtp.mutate(
      { data: { email, code } },
      {
        onSuccess: () => {
          navigate("/admin");
        },
        onError: () => {
          toast({ title: "Invalid code", description: "That code is incorrect or has expired.", variant: "destructive" });
        },
      },
    );
  };

  return (
    <div className="min-h-[100dvh] bg-background flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-sm bg-card border border-border p-8">
        <div className="flex items-center gap-2 mb-6">
          <ShieldCheck className="w-5 h-5 text-primary" />
          <h1 className="font-mono uppercase tracking-wider text-sm text-muted-foreground">Founder Access</h1>
        </div>

        {step === "email" ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <Input
              type="email"
              placeholder="Admin email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="rounded-none"
              autoFocus
            />
            <Button type="submit" className="w-full rounded-none font-mono uppercase tracking-wider" disabled={requestOtp.isPending}>
              {requestOtp.isPending ? "Sending..." : "Send Code"}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            <p className="text-xs text-muted-foreground font-mono">Enter the 6-digit code sent to {email}</p>
            <Input
              type="text"
              inputMode="numeric"
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              maxLength={6}
              className="rounded-none font-mono text-center text-lg tracking-[0.5em]"
              autoFocus
            />
            <Button type="submit" className="w-full rounded-none font-mono uppercase tracking-wider" disabled={verifyOtp.isPending}>
              {verifyOtp.isPending ? "Verifying..." : "Verify"}
            </Button>
            <button
              type="button"
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground font-mono"
              onClick={() => setStep("email")}
            >
              Use a different email
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
