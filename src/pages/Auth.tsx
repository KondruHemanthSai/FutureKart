import { useState, useEffect } from "react";
import { authApi, DEMO_CREDENTIALS, getStoredSession } from "@/lib/api";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { ShieldCheck, Truck, Users } from "lucide-react";

const Auth = () => {
  const navigate = useNavigate();
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const [invitationToken, setInvitationToken] = useState(() =>
    new URLSearchParams(window.location.hash.slice(1)).get("driver-invite") ||
    new URLSearchParams(window.location.hash.slice(1)).get("customer-invite") ||
    ""
  );
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    if (invitationToken) return;
    if (getStoredSession()) {
      const role = getStoredSession()?.user?.role;
      navigate(role === "DRIVER" ? "/driver" : role === "CUSTOMER" ? "/portal" : "/");
    }
  }, [invitationToken, navigate]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isLogin) {
        await authApi.signIn(email, password);
        toast.success("Signed in successfully");
        const role = getStoredSession()?.user?.role;
        navigate(role === "DRIVER" ? "/driver" : role === "CUSTOMER" ? "/portal" : "/");
      } else {
        const res = await authApi.signUp(email, password, fullName, businessName || undefined);
        toast.success(res.dev_verification_token ? "Account created! Verify email in Settings." : "Account created and signed in");
        navigate("/");
      }
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await authApi.resetPassword(invitationToken, newPassword);
      toast.success(res.message);
      window.history.replaceState(null, "", "/auth");
      setInvitationToken("");
      setNewPassword("");
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  if (invitationToken) {
    return (
      <main className="min-h-screen grid place-items-center p-4 bg-background">
        <Card className="w-full max-w-md shadow-soft">
          <CardHeader>
            <CardTitle>Activate your account</CardTitle>
            <CardDescription>Set a password to accept your invitation.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={handleInvitation}>
              <div className="space-y-1">
                <Label htmlFor="driver-new-password">New password</Label>
                <Input
                  id="driver-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={100}
                  required
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Activating..." : "Activate account"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      {/* Left Enterprise Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between p-12 border-r bg-card">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-md bg-primary text-primary-foreground flex items-center justify-center font-bold">
            FK
          </div>
          <div>
            <span className="font-semibold text-lg tracking-tight">FutureKart</span>
            <p className="text-xs text-muted-foreground">Commercial ERP, Billing &amp; Logistics</p>
          </div>
        </div>

        <div className="space-y-6 max-w-md">
          <h1 className="text-3xl font-semibold tracking-tight leading-tight">
            Unified operations for billing, inventory, accounting &amp; fleet dispatch.
          </h1>
          <div className="space-y-3 text-sm text-muted-foreground">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-primary mt-0.5 shrink-0" />
              <span>GST-compliant invoicing, payment links, bank reconciliation and financial statements.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Truck className="h-4 w-4 text-primary mt-0.5 shrink-0" />
              <span>Multi-warehouse stock control with dispatch routing, OTP proof-of-delivery and COD settlement.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Users className="h-4 w-4 text-primary mt-0.5 shrink-0" />
              <span>Dedicated self-service portals for customers and delivery drivers.</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <Link to="/driver" className="hover:text-foreground underline underline-offset-4">Delivery Driver Portal</Link>
          <Link to="/portal" className="hover:text-foreground underline underline-offset-4">Customer Portal</Link>
          <Link to="/track" className="hover:text-foreground underline underline-offset-4">Track Shipment</Link>
        </div>
      </div>

      {/* Right Sign-in / Register Form */}
      <div className="flex items-center justify-center p-6">
        <Card className="w-full max-w-md shadow-soft">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">{isLogin ? "Sign in to FutureKart" : "Create workspace account"}</CardTitle>
            <CardDescription>
              {isLogin ? "Enter your credentials to access your ERP workspace" : "Register your business and admin account"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAuth} className="space-y-3.5">
              {!isLogin && (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="fullName">Full Name *</Label>
                    <Input id="fullName" placeholder="John Doe" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="businessName">Business Name (optional)</Label>
                    <Input id="businessName" placeholder="Acme Retail Pvt Ltd" value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
                  </div>
                </>
              )}
              <div className="space-y-1">
                <Label htmlFor="email">Email *</Label>
                <Input id="email" type="email" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password *</Label>
                  {isLogin && (
                    <button type="button" onClick={() => setResetOpen(true)} className="text-xs text-primary hover:underline">
                      Forgot password?
                    </button>
                  )}
                </div>
                <Input id="password" type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Signing in..." : isLogin ? "Sign In" : "Create Account"}
              </Button>
            </form>

            <div className="text-center text-xs">
              <button type="button" onClick={() => setIsLogin(!isLogin)} className="text-primary hover:underline">
                {isLogin ? "Need an account? Sign up" : "Already have an account? Sign in"}
              </button>
            </div>

            {isLogin && import.meta.env.DEV && (
              <div className="p-3 rounded-md bg-muted/50 text-xs space-y-2 border">
                <div className="flex items-center justify-between">
                  <span className="font-medium">Demo Workspace</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      setEmail(DEMO_CREDENTIALS.email);
                      setPassword(DEMO_CREDENTIALS.password);
                    }}
                  >
                    Fill Credentials
                  </Button>
                </div>
                <p className="text-muted-foreground font-mono">
                  {DEMO_CREDENTIALS.email} / {DEMO_CREDENTIALS.password}
                </p>
              </div>
            )}

            <div className="lg:hidden pt-3 border-t flex flex-wrap justify-center gap-3 text-xs text-muted-foreground">
              <Link to="/driver" className="hover:text-foreground">Driver Portal</Link>
              <Link to="/portal" className="hover:text-foreground">Customer Portal</Link>
              <Link to="/track" className="hover:text-foreground">Track Parcel</Link>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Password recovery</DialogTitle>
            <DialogDescription>Contact your organization administrator to issue a reset link from Team &amp; Security Settings.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Auth;
