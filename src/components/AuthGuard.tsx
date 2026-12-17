import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { authApi, getStoredSession, hasPermission, onAuthChange, type AuthUser } from "@/lib/api";

export const AuthGuard = ({
  children,
  permission,
}: {
  children: React.ReactNode;
  permission?: string;
}) => {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null>(() => getStoredSession()?.user ?? null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const session = getStoredSession();
    if (!session) {
      setLoading(false);
      navigate("/auth");
    } else {
      authApi
        .me()
        .then(({ user: verified }) => {
          setUser(verified);
        })
        .catch(() => {
          authApi.signOut();
          setUser(null);
          navigate("/auth");
        })
        .finally(() => setLoading(false));
    }

    const unsubscribe = onAuthChange((nextSession) => {
      setUser(nextSession?.user ?? null);
      if (!nextSession) {
        navigate("/auth");
      }
    });

    return unsubscribe;
  }, [navigate]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4"></div>
          <p className="text-muted-foreground">Redirecting to login...</p>
        </div>
      </div>
    );
  }

  if (user.role === "DRIVER") return <Navigate to="/driver" replace />;
  if (user.role === "CUSTOMER") return <Navigate to="/portal" replace />;

  if (permission && !hasPermission(permission)) {
    return (
      <div className="flex h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md text-center space-y-3 border rounded-xl p-6 bg-card shadow-medium">
          <h2 className="text-xl font-bold">Access Restricted</h2>
          <p className="text-sm text-muted-foreground">
            Your current role ({user.role || "USER"}) does not have permission (
            <code>{permission}</code>) to access this page.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
