import { useCallback, useEffect, useState } from "react";
import { hasPermission, inventoryApi, inventoryOpsApi, purchasesApi, suppliersApi } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ErrorState, TableSkeleton } from "@/components/PageState";
import { CheckCircle2, ClipboardCheck, FileText, Plus, RotateCcw, ShoppingCart, CreditCard } from "lucide-react";
import { toast } from "sonner";

const Purchases = () => {
  const canEdit = hasPermission("inventory:edit") || hasPermission("suppliers:edit");
  const [orders, setOrders] = useState<any[]>([]);
  const [grns, setGrns] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // PO Creation
  const [poDialogOpen, setPoDialogOpen] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState("");
  const [poWarehouseId, setPoWarehouseId] = useState("");
  const [poExpectedDate, setPoExpectedDate] = useState("");
  const [poNotes, setPoNotes] = useState("");
  const [poItems, setPoItems] = useState<Array<{ product_id: string; ordered_qty: number; unit_cost: number; tax_rate: number }>>([
    { product_id: "", ordered_qty: 10, unit_cost: 0, tax_rate: 5 },
  ]);

  // GRN Receipt Modal
  const [grnDialogPo, setGrnDialogPo] = useState<any>(null);
  const [receiptKey, setReceiptKey] = useState("");
  const [grnLines, setGrnLines] = useState<Array<{ po_item_id: string; product_name: string; remaining: number; received_qty: number; batch_number: string; expiry_date: string }>>([]);

  // Purchase Invoice Modal
  const [invDialogOpen, setInvDialogOpen] = useState(false);
  const [invForm, setInvForm] = useState({ po_id: "", supplier_id: "", invoice_number: "", subtotal: "", tax_amount: "", due_date: "", notes: "" });

  // Pay Purchase Invoice Modal
  const [payTargetInv, setPayTargetInv] = useState<any>(null);
  const [payForm, setPayForm] = useState({ amount: "", payment_mode: "NEFT", reference_no: "", notes: "" });

  // Return Modal
  const [retDialogOpen, setRetDialogOpen] = useState(false);
  const [retForm, setRetForm] = useState({ supplier_id: "", product_id: "", warehouse_id: "", quantity: "1", unit_cost: "", reason: "" });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [poList, grnList, invList, retList, suppList, prodList, whList] = await Promise.all([
        purchasesApi.getOrders(),
        purchasesApi.getGrns(),
        purchasesApi.getInvoices(),
        purchasesApi.getReturns(),
        suppliersApi.list({ archived: false }),
        inventoryApi.getProducts(),
        inventoryOpsApi.getWarehouses(),
      ]);
      setOrders(poList);
      setGrns(grnList);
      setInvoices(invList);
      setReturns(retList);
      setSuppliers(suppList);
      setProducts(prodList.filter((p) => p.item_type !== "service"));
      setWarehouses(whList);
    } catch (err: any) {
      setError(err.message || "Failed to load purchase data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = poItems.filter((i) => i.product_id && i.ordered_qty > 0 && i.unit_cost > 0);
    if (!poSupplierId || validItems.length === 0) {
      toast.error("Select a supplier and add at least one valid product line");
      return;
    }
    try {
      await purchasesApi.createOrder({
        supplier_id: poSupplierId,
        warehouse_id: poWarehouseId || undefined,
        expected_date: poExpectedDate || undefined,
        notes: poNotes || undefined,
        items: validItems,
      });
      toast.success("Purchase Order created");
      setPoDialogOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const openGrnModal = (po: any) => {
    setReceiptKey(crypto.randomUUID());
    setGrnDialogPo(po);
    const lines = (po.items || [])
      .filter((it: any) => it.ordered_qty - it.received_qty > 0)
      .map((it: any) => ({
        po_item_id: it.id,
        product_name: it.product_name,
        remaining: it.ordered_qty - it.received_qty,
        received_qty: it.ordered_qty - it.received_qty,
        batch_number: "",
        expiry_date: "",
      }));
    setGrnLines(lines);
  };

  const handleRecordGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grnDialogPo) return;
    const payloadItems = grnLines
      .filter((l) => l.received_qty > 0)
      .map((l) => ({
        po_item_id: l.po_item_id,
        received_qty: Number(l.received_qty),
        batch_number: l.batch_number || undefined,
        expiry_date: l.expiry_date || undefined,
      }));
    if (payloadItems.length === 0) {
      toast.error("Enter received quantity > 0 for at least one line");
      return;
    }
    try {
      const res = await purchasesApi.recordGrn(grnDialogPo.id, {
        warehouse_id: grnDialogPo.warehouse_id || undefined,
        items: payloadItems,
      }, receiptKey);
      toast.success(`GRN recorded! Stock updated & PO is now ${res.po_status}`);
      setGrnDialogPo(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await purchasesApi.createInvoice({
        po_id: invForm.po_id || undefined,
        supplier_id: invForm.supplier_id,
        invoice_number: invForm.invoice_number,
        subtotal: Number(invForm.subtotal),
        tax_amount: Number(invForm.tax_amount || 0),
        due_date: invForm.due_date || undefined,
        notes: invForm.notes || undefined,
      });
      toast.success("Purchase Invoice created & supplier payable updated");
      setInvDialogOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handlePayInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTargetInv) return;
    try {
      await purchasesApi.payInvoice(payTargetInv.id, {
        amount: Number(payForm.amount),
        payment_mode: payForm.payment_mode,
        reference_no: payForm.reference_no || undefined,
        notes: payForm.notes || undefined,
      });
      toast.success("Supplier payment recorded");
      setPayTargetInv(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCreateReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await purchasesApi.createReturn({
        supplier_id: retForm.supplier_id,
        product_id: retForm.product_id,
        warehouse_id: retForm.warehouse_id || undefined,
        quantity: Number(retForm.quantity),
        unit_cost: retForm.unit_cost ? Number(retForm.unit_cost) : undefined,
        reason: retForm.reason || undefined,
      });
      toast.success("Purchase return processed & stock updated");
      setRetDialogOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Purchases & Procurement</h1>
          <p className="text-muted-foreground">Purchase Orders, GRNs with batch intake, Vendor Bills, Returns & Supplier Payments</p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => { setRetForm({ supplier_id: suppliers[0]?.id || "", product_id: products[0]?.id || "", warehouse_id: warehouses[0]?.id || "", quantity: "1", unit_cost: "", reason: "" }); setRetDialogOpen(true); }} className="gap-2">
              <RotateCcw className="h-4 w-4" /> Purchase Return
            </Button>
            <Button variant="outline" onClick={() => { setInvForm({ po_id: "", supplier_id: suppliers[0]?.id || "", invoice_number: "", subtotal: "", tax_amount: "", due_date: "", notes: "" }); setInvDialogOpen(true); }} className="gap-2">
              <FileText className="h-4 w-4" /> Record Vendor Bill
            </Button>
            <Button onClick={() => { setPoSupplierId(suppliers[0]?.id || ""); setPoWarehouseId(warehouses[0]?.id || ""); setPoDialogOpen(true); }} className="gap-2">
              <Plus className="h-4 w-4" /> New Purchase Order
            </Button>
          </div>
        )}
      </div>

      {error ? (
        <ErrorState message={error} onRetry={loadAll} />
      ) : loading ? (
        <TableSkeleton rows={6} />
      ) : (
        <Tabs defaultValue="orders" className="space-y-4">
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="orders" className="gap-1.5"><ShoppingCart className="h-4 w-4" /> Purchase Orders ({orders.length})</TabsTrigger>
            <TabsTrigger value="grns" className="gap-1.5"><ClipboardCheck className="h-4 w-4" /> Goods Received ({grns.length})</TabsTrigger>
            <TabsTrigger value="invoices" className="gap-1.5"><CreditCard className="h-4 w-4" /> Purchase Invoices ({invoices.length})</TabsTrigger>
            <TabsTrigger value="returns" className="gap-1.5"><RotateCcw className="h-4 w-4" /> Returns ({returns.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="orders">
            <Card>
              <CardHeader><CardTitle>Purchase Orders</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>PO #</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Items Progress</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Status</TableHead>
                      {canEdit && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.length === 0 ? (
                      <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No purchase orders yet.</TableCell></TableRow>
                    ) : orders.map((po) => {
                      const ordered = (po.items || []).reduce((s: number, i: any) => s + i.ordered_qty, 0);
                      const received = (po.items || []).reduce((s: number, i: any) => s + i.received_qty, 0);
                      return (
                        <TableRow key={po.id}>
                          <TableCell className="font-mono font-medium">{po.po_number}</TableCell>
                          <TableCell>{po.supplier_name}</TableCell>
                          <TableCell className="text-xs">{received} / {ordered} units received</TableCell>
                          <TableCell className="text-right font-semibold">₹{Number(po.total_amount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</TableCell>
                          <TableCell>
                            <Badge variant={po.status === "RECEIVED" ? "default" : po.status === "APPROVED" ? "secondary" : "outline"}>
                              {po.status}
                            </Badge>
                          </TableCell>
                          {canEdit && (
                            <TableCell className="text-right space-x-2">
                              {po.status === "DRAFT" && (
                                <Button size="sm" variant="outline" onClick={async () => {
                                  await purchasesApi.approveOrder(po.id);
                                  toast.success("PO approved");
                                  loadAll();
                                }}>
                                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                                </Button>
                              )}
                              {(po.status === "APPROVED" || po.status === "PARTIAL") && (
                                <Button size="sm" onClick={() => openGrnModal(po)}>
                                  Receive Goods (GRN)
                                </Button>
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="grns">
            <Card>
              <CardHeader><CardTitle>Goods Received Notes (GRNs)</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>GRN #</TableHead>
                      <TableHead>Received At</TableHead>
                      <TableHead>Lines & Batches</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {grns.length === 0 ? (
                      <TableRow><TableCell colSpan={3} className="text-center py-8 text-muted-foreground">No GRNs recorded yet.</TableCell></TableRow>
                    ) : grns.map((row) => (
                      <TableRow key={row.grn.id}>
                        <TableCell className="font-mono font-medium">{row.grn.grn_number}</TableCell>
                        <TableCell className="text-xs">{String(row.grn.received_at).slice(0, 10)}</TableCell>
                        <TableCell className="text-xs space-y-1">
                          {(row.items || []).map((it: any) => (
                            <div key={it.id}>
                              {it.product_name} × <strong>{it.received_qty}</strong>
                              {it.batch_number && <span className="text-muted-foreground"> (Batch: {it.batch_number}{it.expiry_date ? `, Exp: ${it.expiry_date}` : ""})</span>}
                            </div>
                          ))}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="invoices">
            <Card>
              <CardHeader><CardTitle>Purchase Invoices & Supplier Payments</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Bill #</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Paid</TableHead>
                      <TableHead>Status</TableHead>
                      {canEdit && <TableHead className="text-right">Action</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoices.length === 0 ? (
                      <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No purchase invoices recorded yet.</TableCell></TableRow>
                    ) : invoices.map((inv) => {
                      const rem = Math.max(0, Number(inv.total_amount) - Number(inv.paid_amount));
                      return (
                        <TableRow key={inv.id}>
                          <TableCell className="font-mono font-medium">{inv.invoice_number}</TableCell>
                          <TableCell>{inv.supplier_name}</TableCell>
                          <TableCell className="text-right">₹{Number(inv.total_amount).toFixed(2)}</TableCell>
                          <TableCell className="text-right text-emerald-600">₹{Number(inv.paid_amount).toFixed(2)}</TableCell>
                          <TableCell>
                            <Badge variant={inv.status === "PAID" ? "default" : inv.status === "PARTIAL" ? "secondary" : "destructive"}>
                              {inv.status}
                            </Badge>
                          </TableCell>
                          {canEdit && (
                            <TableCell className="text-right">
                              {inv.status !== "PAID" && (
                                <Button size="sm" variant="outline" onClick={() => {
                                  setPayTargetInv(inv);
                                  setPayForm({ amount: rem.toFixed(2), payment_mode: "NEFT", reference_no: "", notes: "" });
                                }}>
                                  Record Payment
                                </Button>
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="returns">
            <Card>
              <CardHeader><CardTitle>Purchase Returns</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Return #</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Product</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Credit Amount</TableHead>
                      <TableHead>Reason</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {returns.length === 0 ? (
                      <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No purchase returns recorded.</TableCell></TableRow>
                    ) : returns.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-mono font-medium">{r.return_number}</TableCell>
                        <TableCell>{r.supplier_name}</TableCell>
                        <TableCell>{r.product_name}</TableCell>
                        <TableCell className="text-right">{r.quantity}</TableCell>
                        <TableCell className="text-right font-semibold">₹{Number(r.total_amount).toFixed(2)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{r.reason || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* New PO Dialog */}
      <Dialog open={poDialogOpen} onOpenChange={setPoDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Purchase Order</DialogTitle>
            <DialogDescription>Select supplier, target warehouse, and items to procure.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePo} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Supplier *</Label>
                <Select value={poSupplierId} onValueChange={setPoSupplierId}>
                  <SelectTrigger><SelectValue placeholder="Choose supplier" /></SelectTrigger>
                  <SelectContent>
                    {suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Receiving Warehouse</Label>
                <Select value={poWarehouseId} onValueChange={setPoWarehouseId}>
                  <SelectTrigger><SelectValue placeholder="Default" /></SelectTrigger>
                  <SelectContent>
                    {warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Expected Delivery</Label>
                <Input type="date" value={poExpectedDate} onChange={(e) => setPoExpectedDate(e.target.value)} />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Order Lines</Label>
                <Button type="button" size="sm" variant="outline" onClick={() => setPoItems([...poItems, { product_id: "", ordered_qty: 10, unit_cost: 0, tax_rate: 5 }])}>
                  + Add Line
                </Button>
              </div>
              {poItems.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-5">
                    <Select
                      value={line.product_id}
                      onValueChange={(pid) => {
                        const prod = products.find((p) => p.id === pid);
                        setPoItems(poItems.map((x, i) => i === idx ? {
                          ...x,
                          product_id: pid,
                          unit_cost: prod ? Number(prod.cost_price || prod.selling_price || 0) : x.unit_cost,
                          tax_rate: prod ? Number(prod.tax_rate ?? 5) : x.tax_rate,
                        } : x));
                      }}
                    >
                      <SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger>
                      <SelectContent>
                        {products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} ({p.sku})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <Input className="col-span-2" type="number" min="1" placeholder="Qty" value={line.ordered_qty} onChange={(e) => setPoItems(poItems.map((x, i) => i === idx ? { ...x, ordered_qty: Number(e.target.value) } : x))} />
                  <Input className="col-span-3" type="number" step="0.01" min="0.01" placeholder="Unit Cost ₹" value={line.unit_cost} onChange={(e) => setPoItems(poItems.map((x, i) => i === idx ? { ...x, unit_cost: Number(e.target.value) } : x))} />
                  <Input className="col-span-2" type="number" step="0.1" min="0" placeholder="Tax%" value={line.tax_rate} onChange={(e) => setPoItems(poItems.map((x, i) => i === idx ? { ...x, tax_rate: Number(e.target.value) } : x))} />
                </div>
              ))}
            </div>

            <Input placeholder="Notes / terms..." value={poNotes} onChange={(e) => setPoNotes(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPoDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Create PO</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* GRN Dialog */}
      <Dialog open={!!grnDialogPo} onOpenChange={(o) => !o && setGrnDialogPo(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Goods Received Note — {grnDialogPo?.po_number}</DialogTitle>
            <DialogDescription>Record full or partial quantities received and optional batch/expiry details.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRecordGrn} className="space-y-3">
            {grnLines.map((line, idx) => (
              <div key={line.po_item_id} className="grid grid-cols-12 gap-2 items-center border p-2.5 rounded-lg">
                <div className="col-span-4 text-sm font-medium">
                  {line.product_name}
                  <div className="text-[11px] text-muted-foreground">Pending: {line.remaining}</div>
                </div>
                <Input className="col-span-2" type="number" min="0" max={line.remaining} value={line.received_qty} onChange={(e) => setGrnLines(grnLines.map((x, i) => i === idx ? { ...x, received_qty: Number(e.target.value) } : x))} />
                <Input className="col-span-3" placeholder="Batch # (opt)" value={line.batch_number} onChange={(e) => setGrnLines(grnLines.map((x, i) => i === idx ? { ...x, batch_number: e.target.value } : x))} />
                <Input className="col-span-3" type="date" value={line.expiry_date} onChange={(e) => setGrnLines(grnLines.map((x, i) => i === idx ? { ...x, expiry_date: e.target.value } : x))} />
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setGrnDialogPo(null)}>Cancel</Button>
              <Button type="submit">Post GRN & Update Stock</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Purchase Invoice Dialog */}
      <Dialog open={invDialogOpen} onOpenChange={setInvDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Purchase Invoice</DialogTitle>
            <DialogDescription>Logs vendor bill and credits supplier payable ledger.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateInvoice} className="space-y-3">
            <Select value={invForm.supplier_id} onValueChange={(v) => setInvForm({ ...invForm, supplier_id: v })}>
              <SelectTrigger><SelectValue placeholder="Supplier *" /></SelectTrigger>
              <SelectContent>{suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={invForm.po_id || "none"} onValueChange={(v) => setInvForm({ ...invForm, po_id: v === "none" ? "" : v })}>
              <SelectTrigger><SelectValue placeholder="Link PO (optional)" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No linked PO</SelectItem>
                {orders.map((po) => <SelectItem key={po.id} value={po.id}>{po.po_number} (₹{po.total_amount})</SelectItem>)}
              </SelectContent>
            </Select>
            <Input required placeholder="Vendor Invoice # (e.g. SUP-INV-09)" value={invForm.invoice_number} onChange={(e) => setInvForm({ ...invForm, invoice_number: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <Input required type="number" step="0.01" min="0.01" placeholder="Subtotal ₹" value={invForm.subtotal} onChange={(e) => setInvForm({ ...invForm, subtotal: e.target.value })} />
              <Input type="number" step="0.01" min="0" placeholder="Tax ₹" value={invForm.tax_amount} onChange={(e) => setInvForm({ ...invForm, tax_amount: e.target.value })} />
            </div>
            <Input type="date" value={invForm.due_date} onChange={(e) => setInvForm({ ...invForm, due_date: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setInvDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Save Purchase Invoice</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Pay Purchase Invoice Dialog */}
      <Dialog open={!!payTargetInv} onOpenChange={(o) => !o && setPayTargetInv(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Supplier Payment — {payTargetInv?.invoice_number}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handlePayInvoice} className="space-y-3">
            <Input required type="number" step="0.01" min="0.01" placeholder="Amount ₹" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
            <Input placeholder="Payment Mode (NEFT / UPI / Cheque)" value={payForm.payment_mode} onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })} />
            <Input placeholder="Transaction Reference #" value={payForm.reference_no} onChange={(e) => setPayForm({ ...payForm, reference_no: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPayTargetInv(null)}>Cancel</Button>
              <Button type="submit">Record Payment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Purchase Return Dialog */}
      <Dialog open={retDialogOpen} onOpenChange={setRetDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Purchase Return</DialogTitle>
            <DialogDescription>Deducts inventory and debits supplier balance.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateReturn} className="space-y-3">
            <Select value={retForm.supplier_id} onValueChange={(v) => setRetForm({ ...retForm, supplier_id: v })}>
              <SelectTrigger><SelectValue placeholder="Supplier *" /></SelectTrigger>
              <SelectContent>{suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={retForm.product_id} onValueChange={(v) => setRetForm({ ...retForm, product_id: v })}>
              <SelectTrigger><SelectValue placeholder="Product *" /></SelectTrigger>
              <SelectContent>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} (Stock: {p.stock_quantity})</SelectItem>)}</SelectContent>
            </Select>
            <div className="grid grid-cols-2 gap-2">
              <Input required type="number" min="1" placeholder="Return Qty" value={retForm.quantity} onChange={(e) => setRetForm({ ...retForm, quantity: e.target.value })} />
              <Input type="number" step="0.01" min="0.01" placeholder="Unit Cost ₹ (opt)" value={retForm.unit_cost} onChange={(e) => setRetForm({ ...retForm, unit_cost: e.target.value })} />
            </div>
            <Input placeholder="Reason (damaged on arrival, wrong spec...)" value={retForm.reason} onChange={(e) => setRetForm({ ...retForm, reason: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRetDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Submit Return</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Purchases;
