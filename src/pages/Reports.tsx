import { useCallback, useEffect, useState } from "react";
import { analyticsApi } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ErrorState, TableSkeleton } from "@/components/PageState";
import { formatCurrency } from "@/lib/utils";
import { BarChart3, Download, Printer } from "lucide-react";

const Reports = () => {
  const [period, setPeriod] = useState("daily");
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await analyticsApi.getReports({ period, fromDate, toDate });
      setData(res);
    } catch (err: any) {
      setError(err.message || "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, [period, fromDate, toDate]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const exportSpreadsheetXml = () => {
    if (!data) return;
    const toTableRows = (title: string, rows: any[], cols: string[]) => {
      const head = `<tr>${cols.map((c) => `<th>${c}</th>`).join("")}</tr>`;
      const body = rows.map((r) => `<tr>${cols.map((c) => `<td>${r[c] ?? ""}</td>`).join("")}</tr>`).join("");
      return `<h3>${title}</h3><table border="1">${head}${body}</table><br/>`;
    };
    const html = `<html><head><meta charset="utf-8"></head><body>
      <h2>FutureKart ERP Business Report (${data.fromDate} to ${data.toDate})</h2>
      ${toTableRows("Sales Trend", data.salesSeries, ["bucket", "orders", "revenue"])}
      ${toTableRows("Customer Sales", data.customerSales, ["customer_name", "order_count", "total_sales"])}
      ${toTableRows("Product Sales", data.productSales, ["product_name", "qty_sold", "revenue"])}
      ${toTableRows("Inventory Valuation", data.inventoryReport, ["sku", "name", "stock_quantity", "cost_value", "retail_value"])}
      ${toTableRows("Payments by Mode", data.paymentReport, ["payment_mode", "tx_count", "total_amount"])}
      ${toTableRows("Shipments", data.shipmentReport, ["tracking_number", "customer_name", "status", "shipping_charge"])}
    </body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `futurekart-report-${data.fromDate}-to-${data.toDate}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 md:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Business Reports & Exports</h1>
          <p className="text-muted-foreground">Daily/weekly/monthly sales, customer/product/inventory/payment & shipment reports</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportSpreadsheetXml} disabled={!data} className="gap-2">
            <Download className="h-4 w-4" /> Export Excel (.xls)
          </Button>
          <Button onClick={() => window.print()} disabled={!data} className="gap-2">
            <Printer className="h-4 w-4" /> PDF / Print Report
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6 flex flex-wrap gap-3 items-center">
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
            </SelectContent>
          </Select>
          <Input type="date" className="w-44" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <span className="text-sm text-muted-foreground">to</span>
          <Input type="date" className="w-44" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </CardContent>
      </Card>

      {error ? (
        <ErrorState message={error} onRetry={loadReports} />
      ) : loading || !data ? (
        <TableSkeleton rows={6} />
      ) : (
        <Tabs defaultValue="sales" className="space-y-4">
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="sales" className="gap-1.5"><BarChart3 className="h-4 w-4" /> Sales ({data.salesSeries.length})</TabsTrigger>
            <TabsTrigger value="customers">Customer Sales ({data.customerSales.length})</TabsTrigger>
            <TabsTrigger value="products">Product Sales ({data.productSales.length})</TabsTrigger>
            <TabsTrigger value="inventory">Inventory ({data.inventoryReport.length})</TabsTrigger>
            <TabsTrigger value="payments">Payments ({data.paymentReport.length})</TabsTrigger>
            <TabsTrigger value="shipments">Shipments ({data.shipmentReport.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="sales">
            <Card>
              <CardHeader><CardTitle className="capitalize">{data.period} Sales Summary</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Period Bucket</TableHead><TableHead className="text-right">Orders</TableHead><TableHead className="text-right">Revenue</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {data.salesSeries.length === 0 ? (
                      <TableRow><TableCell colSpan={3} className="text-center py-6 text-muted-foreground">No sales in selected date range.</TableCell></TableRow>
                    ) : data.salesSeries.map((r: any) => (
                      <TableRow key={r.bucket}><TableCell>{r.bucket}</TableCell><TableCell className="text-right">{r.orders}</TableCell><TableCell className="text-right font-semibold">{formatCurrency(r.revenue)}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="customers">
            <Card>
              <CardContent className="pt-6">
                <Table>
                  <TableHeader><TableRow><TableHead>Customer</TableHead><TableHead className="text-right">Orders</TableHead><TableHead className="text-right">Total Sales</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {data.customerSales.length === 0 ? (
                      <TableRow><TableCell colSpan={3} className="text-center py-6 text-muted-foreground">No customer sales data.</TableCell></TableRow>
                    ) : data.customerSales.map((r: any) => (
                      <TableRow key={r.customer_name}><TableCell className="font-medium">{r.customer_name}</TableCell><TableCell className="text-right">{r.order_count}</TableCell><TableCell className="text-right font-semibold">{formatCurrency(r.total_sales)}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="products">
            <Card>
              <CardContent className="pt-6">
                <Table>
                  <TableHeader><TableRow><TableHead>Product</TableHead><TableHead className="text-right">Qty Sold</TableHead><TableHead className="text-right">Revenue</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {data.productSales.length === 0 ? (
                      <TableRow><TableCell colSpan={3} className="text-center py-6 text-muted-foreground">No product sales in period.</TableCell></TableRow>
                    ) : data.productSales.map((r: any) => (
                      <TableRow key={r.product_name}><TableCell className="font-medium">{r.product_name}</TableCell><TableCell className="text-right">{r.qty_sold}</TableCell><TableCell className="text-right font-semibold">{formatCurrency(r.revenue)}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="inventory">
            <Card>
              <CardContent className="pt-6">
                <Table>
                  <TableHeader><TableRow><TableHead>SKU</TableHead><TableHead>Name</TableHead><TableHead className="text-right">Stock</TableHead><TableHead className="text-right">Cost Value</TableHead><TableHead className="text-right">Retail Value</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {data.inventoryReport.map((r: any) => (
                      <TableRow key={r.sku}><TableCell className="font-mono text-xs">{r.sku}</TableCell><TableCell>{r.name}</TableCell><TableCell className="text-right">{r.stock_quantity} {r.unit}</TableCell><TableCell className="text-right">{formatCurrency(r.cost_value)}</TableCell><TableCell className="text-right font-semibold">{formatCurrency(r.retail_value)}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="payments">
            <Card>
              <CardContent className="pt-6">
                <Table>
                  <TableHeader><TableRow><TableHead>Mode</TableHead><TableHead className="text-right">Transactions</TableHead><TableHead className="text-right">Collected</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {data.paymentReport.length === 0 ? (
                      <TableRow><TableCell colSpan={3} className="text-center py-6 text-muted-foreground">No payments recorded in range.</TableCell></TableRow>
                    ) : data.paymentReport.map((r: any) => (
                      <TableRow key={r.payment_mode}><TableCell className="font-medium">{r.payment_mode}</TableCell><TableCell className="text-right">{r.tx_count}</TableCell><TableCell className="text-right font-semibold">{formatCurrency(r.total_amount)}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="shipments">
            <Card>
              <CardContent className="pt-6">
                <Table>
                  <TableHeader><TableRow><TableHead>Tracking #</TableHead><TableHead>Customer</TableHead><TableHead>Driver / Vehicle</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Charge</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {data.shipmentReport.length === 0 ? (
                      <TableRow><TableCell colSpan={5} className="text-center py-6 text-muted-foreground">No shipments in range.</TableCell></TableRow>
                    ) : data.shipmentReport.map((r: any) => (
                      <TableRow key={r.tracking_number}><TableCell className="font-mono text-xs">{r.tracking_number}</TableCell><TableCell>{r.customer_name}</TableCell><TableCell className="text-xs">{r.driver_name || "—"} / {r.vehicle_number || "—"}</TableCell><TableCell>{r.status}</TableCell><TableCell className="text-right">{formatCurrency(r.shipping_charge)}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
};

export default Reports;
