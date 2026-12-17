import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Inventory from "./pages/Inventory";
import Billing from "./pages/Billing";
import Orders from "./pages/Orders";
import Analytics from "./pages/Analytics";
import Customers from "./pages/Customers";
import Suppliers from "./pages/Suppliers";
import Purchases from "./pages/Purchases";
import Quotations from "./pages/Quotations";
import Invoices from "./pages/Invoices";
import Payments from "./pages/Payments";
import Accounting from "./pages/Accounting";
import Productivity from "./pages/Productivity";
import Logistics from "./pages/Logistics";
import Notifications from "./pages/Notifications";
import CustomerPortal from "./pages/CustomerPortal";
import DriverPortal from "./pages/DriverPortal";
import PublicTracking from "./pages/PublicTracking";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";
import { AuthGuard } from "./components/AuthGuard";
import Layout from "./components/Layout";
import ErrorBoundary from "./components/ErrorBoundary";

const queryClient = new QueryClient();

const ProtectedPage = ({ permission, children }: { permission?: string; children: JSX.Element }) => (
  <AuthGuard permission={permission}>
    <Layout>{children}</Layout>
  </AuthGuard>
);

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="light">
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Routes>
              <Route path="/auth" element={<Auth />} />
              <Route path="/portal" element={<CustomerPortal />} />
              <Route path="/driver" element={<DriverPortal />} />
              <Route path="/track" element={<PublicTracking />} />
              <Route path="/track/:trackingNumber" element={<PublicTracking />} />

              <Route path="/" element={<ProtectedPage><Dashboard /></ProtectedPage>} />
              <Route path="/customers" element={<ProtectedPage permission="customers:view"><Customers /></ProtectedPage>} />
              <Route path="/suppliers" element={<ProtectedPage permission="suppliers:view"><Suppliers /></ProtectedPage>} />

              {/* Inventory Focused Views */}
              <Route path="/inventory" element={<ProtectedPage permission="inventory:view"><Inventory /></ProtectedPage>} />
              <Route path="/inventory/warehouses" element={<ProtectedPage permission="inventory:view"><Inventory /></ProtectedPage>} />
              <Route path="/inventory/movements" element={<ProtectedPage permission="inventory:view"><Inventory /></ProtectedPage>} />
              <Route path="/inventory/transfers" element={<ProtectedPage permission="inventory:view"><Inventory /></ProtectedPage>} />
              <Route path="/inventory/adjustments" element={<ProtectedPage permission="inventory:view"><Inventory /></ProtectedPage>} />

              <Route path="/purchases" element={<ProtectedPage permission="inventory:view"><Purchases /></ProtectedPage>} />
              <Route path="/billing" element={<ProtectedPage permission="billing:view"><Billing /></ProtectedPage>} />
              <Route path="/orders" element={<ProtectedPage permission="orders:view"><Orders /></ProtectedPage>} />
              <Route path="/quotations" element={<ProtectedPage permission="orders:view"><Quotations /></ProtectedPage>} />
              <Route path="/invoices" element={<ProtectedPage permission="billing:view"><Invoices /></ProtectedPage>} />
              <Route path="/payments" element={<ProtectedPage permission="billing:view"><Payments /></ProtectedPage>} />

              {/* Finance Focused Views */}
              <Route path="/accounting" element={<ProtectedPage permission="billing:view"><Accounting /></ProtectedPage>} />
              <Route path="/accounting/expenses" element={<ProtectedPage permission="billing:view"><Accounting /></ProtectedPage>} />
              <Route path="/accounting/tax" element={<ProtectedPage permission="billing:view"><Accounting /></ProtectedPage>} />

              {/* Logistics Focused Views */}
              <Route path="/logistics" element={<ProtectedPage><Logistics /></ProtectedPage>} />
              <Route path="/logistics/drivers" element={<ProtectedPage><Logistics /></ProtectedPage>} />
              <Route path="/logistics/vehicles" element={<ProtectedPage><Logistics /></ProtectedPage>} />
              <Route path="/logistics/routes" element={<ProtectedPage><Logistics /></ProtectedPage>} />
              <Route path="/logistics/exceptions" element={<ProtectedPage><Logistics /></ProtectedPage>} />

              <Route path="/reports" element={<ProtectedPage permission="analytics:view"><Reports /></ProtectedPage>} />
              <Route path="/analytics" element={<ProtectedPage permission="analytics:view"><Analytics /></ProtectedPage>} />
              <Route path="/notifications" element={<ProtectedPage><Notifications /></ProtectedPage>} />
              <Route path="/activity" element={<ProtectedPage><Productivity /></ProtectedPage>} />
              <Route path="/settings" element={<ProtectedPage><Settings /></ProtectedPage>} />

              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
