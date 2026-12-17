import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { analyticsApi } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  FileText,
  Package,
  Receipt,
  ShoppingCart,
  Truck,
  Wallet,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCurrency, formatNumber } from "@/lib/utils";
import { DashboardSkeleton, ErrorState } from "@/components/PageState";
import { PageHeader } from "@/components/saas/PageHeader";
import { StatusBadge } from "@/components/saas/StatusBadge";

type DateWindow = "today" | "7d" | "30d" | "90d";

const Dashboard = () => {
  const [range, setRange] = useState<DateWindow>("30d");
  const [stats, setStats] = useState<any>({
    totalRevenue: 0,
    completedOrders: 0,
    lowStockCount: 0,
    outstandingReceivables: 0,
    outstandingPayables: 0,
    pendingOrders: 0,
    activeShipments: 0,
    deliveredShipments: 0,
    failedDeliveries: 0,
  });
  const [recentTransactions, setRecentTransactions] = useState<any[]>([]);
  const [lowStockProducts, setLowStockProducts] = useState<any[]>([]);
  const [revenueTrendData, setRevenueTrendData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchDashboardData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await analyticsApi.getDashboard();
      setStats(data.stats || {});
      setRecentTransactions(data.recentTransactions || []);
      setLowStockProducts(data.lowStockProducts || []);
      setRevenueTrendData(data.revenueTrendData || []);
    } catch (error: any) {
      setErrorMsg(error?.message || "Failed to load dashboard metrics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const slicedTrend = useMemo(() => {
    const days = range === "today" ? 1 : range === "7d" ? 7 : range === "30d" ? 30 : 90;
    return revenueTrendData.slice(-days);
  }, [revenueTrendData, range]);

  const periodTotals = useMemo(() => {
    const days = range === "today" ? 1 : range === "7d" ? 7 : range === "30d" ? 30 : 90;
    const current = revenueTrendData.slice(-days).reduce((acc, r) => acc + Number(r.revenue || 0), 0);
    const prev = revenueTrendData.slice(-days * 2, -days).reduce((acc, r) => acc + Number(r.revenue || 0), 0);
    const pct = prev > 0 ? Math.round(((current - prev) / prev) * 100) : null;
    return { current, pct };
  }, [revenueTrendData, range]);

  if (loading) return <DashboardSkeleton />;

  const delivered = Number(stats.deliveredShipments || 0);
  const failed = Number(stats.failedDeliveries || 0);
  const active = Number(stats.activeShipments || 0);
  const totalShip = delivered + failed + active;
  const deliverySuccessRate = delivered + failed > 0 ? Math.round((delivered / (delivered + failed)) * 100) : 100;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="Overview"
        description="Key commercial metrics, cash position, fulfillment health and operational alerts."
        breadcrumbs={[{ label: "Overview" }, { label: "Dashboard" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border bg-card p-0.5">
              {(["today", "7d", "30d", "90d"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors ${
                    range === r ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {r === "today" ? "Today" : r.toUpperCase()}
                </button>
              ))}
            </div>
            <Button asChild size="sm" className="h-8 gap-1.5">
              <Link to="/billing">
                <Receipt className="h-3.5 w-3.5" /> New Sale
              </Link>
            </Button>
          </div>
        }
      />

      {errorMsg && <ErrorState title="Dashboard failed to load" message={errorMsg} onRetry={fetchDashboardData} />}

      {/* Strictly 4 Core KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="shadow-soft">
          <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Total Sales</CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tabular-nums">{formatCurrency(stats.totalRevenue || 0)}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {periodTotals.pct !== null
                ? `${periodTotals.pct >= 0 ? "+" : ""}${periodTotals.pct}% vs prior ${range}`
                : `${formatNumber(stats.completedOrders || 0)} completed orders`}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Outstanding Payments</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tabular-nums">{formatCurrency(stats.outstandingReceivables || 0)}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Payables due: {formatCurrency(stats.outstandingPayables || 0)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Pending Orders</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tabular-nums">{formatNumber(stats.pendingOrders || 0)}</div>
            <p className="text-xs text-muted-foreground mt-1">
              <Link to="/orders" className="text-primary hover:underline inline-flex items-center gap-0.5">
                Review fulfillment queue <ArrowUpRight className="h-3 w-3" />
              </Link>
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Active Shipments</CardTitle>
            <Truck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tabular-nums">{formatNumber(active)}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {deliverySuccessRate}% delivery success rate
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions Strip */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-4 py-2.5 text-xs">
        <span className="font-medium text-muted-foreground mr-2">Quick Actions:</span>
        <Button asChild variant="outline" size="sm" className="h-7 text-xs gap-1.5">
          <Link to="/invoices"><FileText className="h-3.5 w-3.5" /> Create Invoice</Link>
        </Button>
        <Button asChild variant="outline" size="sm" className="h-7 text-xs gap-1.5">
          <Link to="/purchases"><ShoppingCart className="h-3.5 w-3.5" /> New Purchase Order</Link>
        </Button>
        <Button asChild variant="outline" size="sm" className="h-7 text-xs gap-1.5">
          <Link to="/inventory"><Package className="h-3.5 w-3.5" /> Manage Stock</Link>
        </Button>
        <Button asChild variant="outline" size="sm" className="h-7 text-xs gap-1.5">
          <Link to="/logistics"><Truck className="h-3.5 w-3.5" /> Dispatch Shipment</Link>
        </Button>
      </div>

      {/* Main Analytics Row: Sales Trend + Delivery Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 shadow-soft">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Sales Trend</CardTitle>
              <CardDescription>Daily revenue for selected window</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
              <Link to="/reports">Full Reports →</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {slicedTrend.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-xs text-muted-foreground border border-dashed rounded-md">
                No sales transactions recorded yet for this window.
              </div>
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={slicedTrend}>
                    <defs>
                      <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--popover))",
                        borderColor: "hsl(var(--border))",
                        borderRadius: "6px",
                        fontSize: "12px",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="hsl(var(--primary))"
                      strokeWidth={2}
                      fill="url(#salesFill)"
                      name="Revenue (₹)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Delivery Performance</CardTitle>
              <CardDescription>Fleet &amp; courier status split</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
              <Link to="/logistics">Logistics →</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Completion Rate</span>
                <span className="font-semibold tabular-nums">{deliverySuccessRate}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div className="h-full bg-emerald-500 transition-all" style={{ width: `${deliverySuccessRate}%` }} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center pt-1">
              <div className="p-2.5 rounded-md border bg-muted/20">
                <div className="text-lg font-semibold tabular-nums text-emerald-600">{delivered}</div>
                <div className="text-[11px] text-muted-foreground">Delivered</div>
              </div>
              <div className="p-2.5 rounded-md border bg-muted/20">
                <div className="text-lg font-semibold tabular-nums text-amber-600">{active}</div>
                <div className="text-[11px] text-muted-foreground">In Transit</div>
              </div>
              <div className="p-2.5 rounded-md border bg-muted/20">
                <div className="text-lg font-semibold tabular-nums text-rose-600">{failed}</div>
                <div className="text-[11px] text-muted-foreground">Exceptions</div>
              </div>
            </div>

            <div className="pt-2 border-t flex items-center justify-between text-xs text-muted-foreground">
              <span>Total tracked shipments</span>
              <span className="font-medium text-foreground tabular-nums">{totalShip}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Business Alerts + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="shadow-soft">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Business Alerts</CardTitle>
              <CardDescription>Items requiring operational attention</CardDescription>
            </div>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {lowStockProducts.length === 0 && failed === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                No urgent stock or delivery alerts.
              </p>
            ) : (
              <div className="divide-y">
                {failed > 0 && (
                  <Link to="/logistics/exceptions" className="flex items-center justify-between py-2.5 text-xs hover:bg-muted/40 px-1 rounded">
                    <span className="font-medium text-rose-600">{failed} failed delivery exception(s)</span>
                    <StatusBadge status="OPEN" />
                  </Link>
                )}
                {lowStockProducts.slice(0, 5).map((p) => (
                  <Link key={p.id} to="/inventory" className="flex items-center justify-between py-2.5 text-xs hover:bg-muted/40 px-1 rounded">
                    <div>
                      <p className="font-medium text-foreground">{p.name}</p>
                      <p className="text-muted-foreground">SKU: {p.sku} • Remaining: {p.stock_quantity}</p>
                    </div>
                    <StatusBadge status={p.stock_quantity <= 0 ? "OUT_OF_STOCK" : "LOW_STOCK"} />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest orders and commercial transactions</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
              <Link to="/activity">Full Audit →</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentTransactions.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No recent transactions yet.</p>
            ) : (
              <div className="divide-y">
                {recentTransactions.slice(0, 5).map((tx: any, i: number) => (
                  <div key={tx.id || i} className="flex items-center justify-between py-2.5 text-xs">
                    <div className="min-w-0 pr-3">
                      <p className="font-medium truncate">{tx.title || tx.customer_name || `Order #${tx.order_number || i + 1}`}</p>
                      <p className="text-muted-foreground truncate">{String(tx.created_at || "").slice(0, 10)} • {tx.type || tx.status}</p>
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <p className="font-semibold tabular-nums">{formatCurrency(tx.amount || tx.total || 0)}</p>
                      <StatusBadge status={tx.status || "COMPLETED"} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;
