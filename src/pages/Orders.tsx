import { useCallback, useEffect, useState } from "react";
import { customersApi, hasPermission, inventoryApi, ordersApi } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { formatCurrency, formatNumber } from "@/lib/utils";
import { ErrorState, TableSkeleton } from "@/components/PageState";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PageHeader } from "@/components/saas/PageHeader";
import { DataToolbar } from "@/components/saas/DataToolbar";
import { StatusBadge } from "@/components/saas/StatusBadge";
import { FormSection } from "@/components/saas/FormSection";
import {
  Download, Plus, CheckCircle2, FileText, Truck, Ban, ClipboardCheck, Printer,
  ChevronLeft, ChevronRight, MoreHorizontal, Receipt,
} from "lucide-react";
import { toast } from "sonner";

const Orders = () => {
  const canCreate = hasPermission("orders:create");
  const canEdit = hasPermission("orders:edit");
  const [orders, setOrders] = useState<any[]>([]);
  const [allOrders, setAllOrders] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "7d" | "30d">("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "total_desc" | "total_asc">("newest");

  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [soCustomerId, setSoCustomerId] = useState("");
  const [soCustomerName, setSoCustomerName] = useState("Walk-in Customer");
  const [soShippingAddr, setSoShippingAddr] = useState("");
  const [soDiscount, setSoDiscount] = useState("0");
  const [soStatus, setSoStatus] = useState("CONFIRMED");
  const [soNotes, setSoNotes] = useState("");
  const [soItems, setSoItems] = useState<Array<{ product_id: string; product_name: string; quantity: number; unit_price: number; discount_amount: number }>>([
    { product_id: "", product_name: "", quantity: 1, unit_price: 0, discount_amount: 0 },
  ]);

  const [fulfillOrderTarget, setFulfillOrderTarget] = useState<any>(null);
  const [fulfillQtys, setFulfillQtys] = useState<Record<string, number>>({});
  const [cancelTarget, setCancelTarget] = useState<any>(null);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ordersWithItems, custs, prods] = await Promise.all([
        ordersApi.getOrders(),
        customersApi.list({ archived: false }).catch(() => []),
        inventoryApi.getProducts().catch(() => []),
      ]);
      setOrders(ordersWithItems || []);
      setAllOrders(ordersWithItems || []);
      setCustomers(custs || []);
      setProducts(prods || []);
    } catch (error: any) {
      setErrorMsg(error?.message || "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    const now = Date.now();
    const filtered = allOrders.filter((order) => {
      if (statusFilter !== "all" && String(order.status).toLowerCase() !== statusFilter.toLowerCase()) return false;
      if (dateFilter !== "all") {
        const orderTime = new Date(order.created_at).getTime();
        if (dateFilter === "today") {
          const start = new Date(); start.setHours(0, 0, 0, 0);
          if (orderTime < start.getTime()) return false;
        } else if (dateFilter === "7d" && now - orderTime > 7 * 86400000) return false;
        else if (dateFilter === "30d" && now - orderTime > 30 * 86400000) return false;
      }
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        String(order.order_number || "").toLowerCase().includes(q) ||
        String(order.customer_name || "").toLowerCase().includes(q) ||
        String(order.table_number || "").toLowerCase().includes(q) ||
        Boolean(order.items?.some((item: any) => item.product_name?.toLowerCase().includes(q)))
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === "oldest") return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sortBy === "total_desc") return Number(b.total) - Number(a.total);
      if (sortBy === "total_asc") return Number(a.total) - Number(b.total);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    setOrders(sorted);
    setCurrentPage(1);
  }, [searchTerm, statusFilter, dateFilter, sortBy, allOrders]);

  const handleExportCsv = () => {
    const headers = ["Order Number", "Date", "Customer", "Status", "Subtotal", "Tax", "Total"];
    const rows = orders.map((o) => [
      o.order_number,
      new Date(o.created_at).toISOString(),
      `"${(o.customer_name || o.table_number || "Walk-in").replace(/"/g, '""')}"`,
      o.status,
      o.subtotal,
      o.tax,
      o.total,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `futurekart-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateSalesOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = soItems.filter((i) => i.product_id && i.quantity > 0);
    if (valid.length === 0) {
      toast.error("Select at least one product");
      return;
    }
    try {
      await ordersApi.createOrder(valid, undefined, soCustomerId || undefined, {
        customer_name: soCustomerName || "Walk-in Customer",
        shipping_address: soShippingAddr || undefined,
        discount_amount: Number(soDiscount || 0),
        status: soStatus,
        notes: soNotes || undefined,
      });
      toast.success("Sales Order created");
      setNewOrderOpen(false);
      fetchOrders();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedOrders = orders.slice(startIndex, endIndex);
  const totalPages = Math.max(1, Math.ceil(orders.length / itemsPerPage));

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <PageHeader
        title="Sales Orders"
        description="Track order lifecycle, partial fulfillment, invoicing and shipment handoff."
        breadcrumbs={[{ label: "Sales" }, { label: "Orders" }]}
        actions={
          <>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={handleExportCsv} disabled={orders.length === 0}>
              <Download className="h-3.5 w-3.5" /> Export
            </Button>
            {canCreate && (
              <Button size="sm" onClick={() => setNewOrderOpen(true)} className="gap-1.5">
                <Plus className="h-4 w-4" /> New Sales Order
              </Button>
            )}
          </>
        }
      />

      {errorMsg && <ErrorState title="Could not load orders" message={errorMsg} onRetry={fetchOrders} />}

      <Card className="shadow-soft">
        <CardContent className="pt-5 space-y-4">
          <DataToolbar
            search={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Search order #, customer or product..."
            quickFilters={
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40 h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="PENDING">Pending</SelectItem>
                  <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                  <SelectItem value="PARTIAL">Partial</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            }
            advancedFilters={
              <div className="space-y-4">
                <div className="space-y-1">
                  <Label className="text-xs">Date Window</Label>
                  <Select value={dateFilter} onValueChange={(v) => setDateFilter(v as any)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Time</SelectItem>
                      <SelectItem value="today">Today</SelectItem>
                      <SelectItem value="7d">Last 7 Days</SelectItem>
                      <SelectItem value="30d">Last 30 Days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Sort Order</Label>
                  <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="newest">Newest First</SelectItem>
                      <SelectItem value="oldest">Oldest First</SelectItem>
                      <SelectItem value="total_desc">Highest Total</SelectItem>
                      <SelectItem value="total_asc">Lowest Total</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            }
          />

          {loading ? (
            <TableSkeleton rows={6} />
          ) : orders.length === 0 ? (
            <div className="text-center py-10 text-xs text-muted-foreground">No orders match the current filters.</div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order #</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Fulfillment</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="w-12 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedOrders.map((order) => {
                    const isCancelled = String(order.status).toLowerCase() === "cancelled";
                    const isCompleted = String(order.status).toLowerCase() === "completed";
                    const fulfilledQty = order.items?.reduce((s: number, i: any) => s + (i.fulfilled_qty ?? i.quantity), 0) || 0;
                    const totalQty = order.items?.reduce((s: number, i: any) => s + i.quantity, 0) || 0;
                    return (
                      <TableRow key={order.id} className="cursor-pointer" onClick={() => setSelectedOrder(order)}>
                        <TableCell className="font-mono text-xs font-medium">#{order.order_number}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{new Date(order.created_at).toLocaleDateString()}</TableCell>
                        <TableCell className="font-medium">{order.customer_name || order.table_number || "Walk-in"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground tabular-nums">
                          {fulfilledQty}/{totalQty} units
                        </TableCell>
                        <TableCell><StatusBadge status={order.status} /></TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(order.total)}</TableCell>
                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="icon" variant="ghost" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setSelectedOrder(order)}>
                                <Receipt className="h-3.5 w-3.5" /> View Details &amp; Print
                              </DropdownMenuItem>
                              {canEdit && String(order.status).toUpperCase() === "PENDING" && (
                                <DropdownMenuItem onClick={async () => { await ordersApi.confirmOrder(order.id); toast.success("Order confirmed"); fetchOrders(); }}>
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Order
                                </DropdownMenuItem>
                              )}
                              {canEdit && !isCompleted && !isCancelled && (
                                <DropdownMenuItem onClick={() => {
                                  setFulfillOrderTarget(order);
                                  const init: Record<string, number> = {};
                                  (order.items || []).forEach((it: any) => { init[it.id] = Math.max(0, it.quantity - (it.fulfilled_qty || 0)); });
                                  setFulfillQtys(init);
                                }}>
                                  <ClipboardCheck className="h-3.5 w-3.5" /> Record Fulfillment
                                </DropdownMenuItem>
                              )}
                              {canEdit && !isCancelled && !order.invoice_id && (
                                <DropdownMenuItem onClick={async () => { await ordersApi.convertToInvoice(order.id, true); toast.success("Tax Invoice created"); fetchOrders(); }}>
                                  <FileText className="h-3.5 w-3.5" /> Generate Invoice
                                </DropdownMenuItem>
                              )}
                              {canEdit && !isCancelled && !order.shipment_status && (
                                <DropdownMenuItem onClick={async () => { await ordersApi.convertToShipment(order.id); toast.success("Ready for Shipment"); fetchOrders(); }}>
                                  <Truck className="h-3.5 w-3.5" /> Convert to Shipment
                                </DropdownMenuItem>
                              )}
                              {canEdit && !isCancelled && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem className="text-destructive" onClick={() => setCancelTarget(order)}>
                                    <Ban className="h-3.5 w-3.5" /> Cancel &amp; Restore Stock
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              {orders.length > itemsPerPage && (
                <div className="flex justify-between items-center pt-3 border-t text-xs text-muted-foreground">
                  <span>Showing {startIndex + 1}-{Math.min(endIndex, orders.length)} of {orders.length}</span>
                  <div className="flex items-center gap-2">
                    <Select value={itemsPerPage.toString()} onValueChange={(v) => { setItemsPerPage(Number(v)); setCurrentPage(1); }}>
                      <SelectTrigger className="w-16 h-8"><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="10">10</SelectItem><SelectItem value="20">20</SelectItem><SelectItem value="50">50</SelectItem></SelectContent>
                    </Select>
                    <Button size="icon" variant="outline" className="h-8 w-8" disabled={currentPage <= 1} onClick={() => setCurrentPage(currentPage - 1)}><ChevronLeft className="h-4 w-4" /></Button>
                    <Button size="icon" variant="outline" className="h-8 w-8" disabled={currentPage >= totalPages} onClick={() => setCurrentPage(currentPage + 1)}><ChevronRight className="h-4 w-4" /></Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* New Sales Order Modal */}
      <Dialog open={newOrderOpen} onOpenChange={setNewOrderOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Sales Order</DialogTitle>
            <DialogDescription>Choose customer, line items and optional shipping or discount details.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSalesOrder} className="space-y-4">
            <FormSection title="Customer & Status">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Customer</Label>
                  <Select
                    value={soCustomerId || "walkin"}
                    onValueChange={(v) => {
                      if (v === "walkin") { setSoCustomerId(""); setSoCustomerName("Walk-in Customer"); }
                      else {
                        const c = customers.find((x) => x.id === v);
                        setSoCustomerId(v);
                        setSoCustomerName(c?.name || "Customer");
                        setSoShippingAddr(c?.shipping_address || c?.billing_address || "");
                      }
                    }}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="walkin">Walk-in Customer</SelectItem>
                      {customers.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1"><Label className="text-xs">Customer Name</Label><Input value={soCustomerName} onChange={(e) => setSoCustomerName(e.target.value)} /></div>
                <div className="space-y-1">
                  <Label className="text-xs">Initial Status</Label>
                  <Select value={soStatus} onValueChange={setSoStatus}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PENDING">Pending Approval</SelectItem>
                      <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                      <SelectItem value="completed">Completed Immediately</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </FormSection>

            <FormSection title="Order Items">
              <div className="space-y-2">
                {soItems.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-6">
                      <Select
                        value={line.product_id}
                        onValueChange={(pid) => {
                          const prod = products.find((p) => p.id === pid);
                          if (!prod) return;
                          setSoItems(soItems.map((x, i) => i === idx ? { ...x, product_id: pid, product_name: prod.name, unit_price: Number(prod.selling_price) } : x));
                        }}
                      >
                        <SelectTrigger><SelectValue placeholder="Choose product" /></SelectTrigger>
                        <SelectContent>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} (₹{p.selling_price})</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <Input className="col-span-3" type="number" min="1" value={line.quantity} onChange={(e) => setSoItems(soItems.map((x, i) => i === idx ? { ...x, quantity: Number(e.target.value) } : x))} />
                    <Input className="col-span-3" type="number" min="0" step="0.01" placeholder="Disc ₹" value={line.discount_amount} onChange={(e) => setSoItems(soItems.map((x, i) => i === idx ? { ...x, discount_amount: Number(e.target.value) } : x))} />
                  </div>
                ))}
                <Button type="button" size="sm" variant="outline" onClick={() => setSoItems([...soItems, { product_id: "", product_name: "", quantity: 1, unit_price: 0, discount_amount: 0 }])}>
                  + Add Line
                </Button>
              </div>
            </FormSection>

            <FormSection title="Shipping, Discount & Notes" collapsible defaultOpen={false}>
              <Input placeholder="Shipping Address" value={soShippingAddr} onChange={(e) => setSoShippingAddr(e.target.value)} />
              <div className="grid grid-cols-2 gap-3">
                <Input type="number" min="0" step="0.01" placeholder="Order Discount ₹" value={soDiscount} onChange={(e) => setSoDiscount(e.target.value)} />
                <Input placeholder="Notes" value={soNotes} onChange={(e) => setSoNotes(e.target.value)} />
              </div>
            </FormSection>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setNewOrderOpen(false)}>Cancel</Button>
              <Button type="submit">Create Order</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Partial Fulfillment Dialog */}
      <Dialog open={!!fulfillOrderTarget} onOpenChange={(o) => !o && setFulfillOrderTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Fulfillment — #{fulfillOrderTarget?.order_number}</DialogTitle>
            <DialogDescription>Specify quantities dispatched now.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {(fulfillOrderTarget?.items || []).map((it: any) => {
              const rem = Math.max(0, it.quantity - (it.fulfilled_qty || 0));
              return (
                <div key={it.id} className="flex items-center justify-between text-sm gap-2 border p-2 rounded">
                  <span>{it.product_name} (Remaining: {rem})</span>
                  <Input
                    type="number"
                    min="0"
                    max={rem}
                    className="w-24 text-right"
                    value={fulfillQtys[it.id] ?? 0}
                    onChange={(e) => setFulfillQtys({ ...fulfillQtys, [it.id]: Number(e.target.value) })}
                  />
                </div>
              );
            })}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setFulfillOrderTarget(null)}>Cancel</Button>
              <Button
                onClick={async () => {
                  const payload = Object.entries(fulfillQtys).filter(([, q]) => q > 0).map(([order_item_id, fulfill_qty]) => ({ order_item_id, fulfill_qty }));
                  if (payload.length === 0) { toast.error("Enter quantity > 0"); return; }
                  await ordersApi.fulfillOrder(fulfillOrderTarget.id, payload);
                  toast.success("Fulfillment recorded");
                  setFulfillOrderTarget(null);
                  fetchOrders();
                }}
              >
                Save Fulfillment
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Order Detail Side Drawer */}
      <Sheet open={!!selectedOrder} onOpenChange={(o) => !o && setSelectedOrder(null)}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle className="flex items-center justify-between pr-6">
              <span>Order #{selectedOrder?.order_number}</span>
              <StatusBadge status={selectedOrder?.status} />
            </SheetTitle>
            <SheetDescription>
              {selectedOrder?.customer_name || "Walk-in Customer"} • {selectedOrder && new Date(selectedOrder.created_at).toLocaleString()}
            </SheetDescription>
          </SheetHeader>
          {selectedOrder && (
            <div className="space-y-4">
              {selectedOrder.shipping_address && (
                <p className="text-xs text-muted-foreground">
                  <strong>Ship To:</strong> {selectedOrder.shipping_address}
                </p>
              )}
              <Table>
                <TableHeader><TableRow><TableHead>Item</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
                <TableBody>
                  {selectedOrder.items?.map((item: any) => (
                    <TableRow key={item.id}>
                      <TableCell>{item.product_name}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatNumber(item.quantity)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(item.total_price)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Separator />
              <div className="space-y-1 text-xs text-right">
                <div>Subtotal: <span className="tabular-nums">{formatCurrency(selectedOrder.subtotal)}</span></div>
                {Number(selectedOrder.discount_amount || 0) > 0 && (
                  <div className="text-emerald-600">Discount: -{formatCurrency(selectedOrder.discount_amount)}</div>
                )}
                <div>GST: <span className="tabular-nums">{formatCurrency(selectedOrder.tax)}</span></div>
                <div className="text-base font-bold pt-1">Total: <span className="text-primary tabular-nums">{formatCurrency(selectedOrder.total)}</span></div>
              </div>
              <Button className="w-full" variant="outline" onClick={() => window.print()}>
                <Printer className="h-4 w-4 mr-1.5" /> Print Order Summary
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={!!cancelTarget}
        onOpenChange={(o) => !o && setCancelTarget(null)}
        title={`Cancel Order #${cancelTarget?.order_number}?`}
        description="This cancels the order and restores deducted product inventory back to stock."
        confirmLabel="Cancel & Restore Stock"
        onConfirm={async () => {
          if (!cancelTarget) return;
          await ordersApi.cancelOrder(cancelTarget.id, "Cancelled by staff");
          toast.success("Order cancelled & inventory restored");
          setCancelTarget(null);
          fetchOrders();
        }}
      />
    </div>
  );
};

export default Orders;
