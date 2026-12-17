import { useCallback, useEffect, useState } from "react";
import { customersApi, hasPermission, invoicesApi, paymentsApi } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ErrorState, TableSkeleton } from "@/components/PageState";
import { formatCurrency } from "@/lib/utils";
import { CreditCard, Plus, Printer, RotateCcw, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";

const Payments = () => {
  const canEdit = hasPermission("billing:create");
  const [summary, setSummary] = useState<any>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [openInvoices, setOpenInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [payDialogOpen, setPayDialogOpen] = useState(false);
  const [form, setForm] = useState({
    customer_id: "",
    customer_name: "Walk-in Customer",
    payment_type: "RECEIPT",
    payment_mode: "UPI",
    amount: "",
    reference_no: "",
    payment_date: new Date().toISOString().slice(0, 10),
    notes: "",
  });
  const [allocMap, setAllocMap] = useState<Record<string, string>>({});
  const [receiptModal, setReceiptModal] = useState<any>(null);
  const [allocAdvanceTarget, setAllocAdvanceTarget] = useState<any>(null);
  const [advanceAllocMap, setAdvanceAllocMap] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [payRes, custs, invs] = await Promise.all([
        paymentsApi.list(),
        customersApi.list({ archived: false }).catch(() => []),
        invoicesApi.list(),
      ]);
      setSummary(payRes.summary);
      setPayments(payRes.payments);
      setCustomers(custs);
      setOpenInvoices(invs.filter((i: any) =>
        (i.doc_type === "SALES" || i.doc_type === "DEBIT_NOTE")
        && (i.status === "UNPAID" || i.status === "PARTIAL" || i.status === "OVERDUE")
        && Number(i.balance_due) > 0.01
      ));
    } catch (err: any) {
      setError(err.message || "Failed to load payments");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const allocations = Object.entries(allocMap)
      .filter(([, v]) => Number(v) > 0)
      .map(([invoice_id, v]) => ({ invoice_id, amount: Number(v) }));
    try {
      await paymentsApi.recordPayment({
        ...form,
        customer_id: form.customer_id || null,
        amount: Number(form.amount),
        allocations,
      });
      toast.success("Payment receipt recorded");
      setPayDialogOpen(false);
      setAllocMap({});
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const customerOpenInvoices = openInvoices.filter((i) => !form.customer_id || i.customer_id === form.customer_id);

  return (
    <div className="p-6 md:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Payments & Receivables</h1>
          <p className="text-muted-foreground">Cash, UPI, Bank, Card & Cheque receipts, multi-invoice allocation, advances & refunds</p>
        </div>
        {canEdit && (
          <Button onClick={() => { setAllocMap({}); setPayDialogOpen(true); }} className="gap-2">
            <Plus className="h-4 w-4" /> Record Payment
          </Button>
        )}
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Total Collected</CardTitle></CardHeader><CardContent className="text-2xl font-bold text-emerald-600">{formatCurrency(summary.total_collected)}</CardContent></Card>
          <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Open Receivables</CardTitle></CardHeader><CardContent className="text-2xl font-bold text-primary">{formatCurrency(summary.total_receivable)}</CardContent></Card>
          <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Overdue Balance</CardTitle></CardHeader><CardContent className={`text-2xl font-bold ${summary.overdue_amount > 0 ? "text-destructive" : ""}`}>{formatCurrency(summary.overdue_amount)}</CardContent></Card>
          <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Unallocated Advances</CardTitle></CardHeader><CardContent className="text-2xl font-bold">{formatCurrency(summary.unallocated_advances)}</CardContent></Card>
        </div>
      )}

      {error ? (
        <ErrorState message={error} onRetry={loadAll} />
      ) : loading ? (
        <TableSkeleton rows={5} />
      ) : (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5" /> Payment Receipts ({payments.length})</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Receipt #</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Mode & Ref</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Unallocated</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">No payments recorded yet.</TableCell></TableRow>
                ) : payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono font-medium">{p.receipt_number}</TableCell>
                    <TableCell>{p.customer_name}</TableCell>
                    <TableCell className="text-xs">
                      <Badge variant="outline">{p.payment_mode}</Badge>
                      {p.reference_no && <div className="text-muted-foreground mt-0.5">{p.reference_no}</div>}
                    </TableCell>
                    <TableCell className="text-xs">{p.payment_date}</TableCell>
                    <TableCell className="text-right font-semibold">{formatCurrency(p.amount)}</TableCell>
                    <TableCell className="text-right text-xs">{formatCurrency(p.unallocated_amount)}</TableCell>
                    <TableCell>
                      <Badge variant={p.status === "REFUNDED" ? "destructive" : "default"}>{p.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button size="icon" variant="ghost" title="Print Receipt" onClick={() => setReceiptModal(p)}><Printer className="h-4 w-4" /></Button>
                      {canEdit && p.status !== "REFUNDED" && Number(p.unallocated_amount) > 0.01 && (
                        <Button size="sm" variant="outline" onClick={() => { setAdvanceAllocMap({}); setAllocAdvanceTarget(p); }}>
                          <ArrowUpRight className="h-3.5 w-3.5 mr-1" /> Allocate
                        </Button>
                      )}
                      {canEdit && p.status !== "REFUNDED" && (
                        <Button size="icon" variant="ghost" title="Refund" onClick={async () => {
                          await paymentsApi.refund(p.id, "Customer refund");
                          toast.success("Payment refunded");
                          loadAll();
                        }}><RotateCcw className="h-4 w-4 text-destructive" /></Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Record Payment Dialog */}
      <Dialog open={payDialogOpen} onOpenChange={setPayDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Record Payment / Advance / Refund</DialogTitle>
            <DialogDescription>Allocate directly across open invoices or hold as customer advance.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Customer</Label>
                <Select
                  value={form.customer_id || "walkin"}
                  onValueChange={(v) => {
                    if (v === "walkin") setForm({ ...form, customer_id: "", customer_name: "Walk-in Customer" });
                    else {
                      const c = customers.find((x) => x.id === v);
                      setForm({ ...form, customer_id: v, customer_name: c?.name || "Customer" });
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
              <div className="space-y-1">
                <Label>Payment Type</Label>
                <Select value={form.payment_type} onValueChange={(v) => setForm({ ...form, payment_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RECEIPT">Invoice Receipt</SelectItem>
                    <SelectItem value="ADVANCE">Advance Payment</SelectItem>
                    <SelectItem value="REFUND">Customer Refund</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Payment Mode</Label>
                <Select value={form.payment_mode} onValueChange={(v) => setForm({ ...form, payment_mode: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CASH">Cash</SelectItem>
                    <SelectItem value="UPI">UPI</SelectItem>
                    <SelectItem value="BANK_TRANSFER">Bank Transfer / NEFT</SelectItem>
                    <SelectItem value="CARD">Card</SelectItem>
                    <SelectItem value="CHEQUE">Cheque</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Total Amount (₹) *</Label>
                <Input required type="number" step="0.01" min="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Reference / UTR / Cheque #</Label>
                <Input value={form.reference_no} onChange={(e) => setForm({ ...form, reference_no: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Payment Date</Label>
                <Input type="date" value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} />
              </div>
            </div>

            {form.payment_type === "RECEIPT" && customerOpenInvoices.length > 0 && (
              <div className="space-y-2 border rounded-lg p-3">
                <Label>Allocate Across Unpaid Invoices (Optional)</Label>
                {customerOpenInvoices.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between text-xs gap-2">
                    <span><strong>{inv.invoice_number}</strong> — {inv.customer_name} (Due: {formatCurrency(inv.balance_due)})</span>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      max={inv.balance_due}
                      className="w-32 text-right h-8"
                      placeholder="0.00"
                      value={allocMap[inv.id] || ""}
                      onChange={(e) => setAllocMap({ ...allocMap, [inv.id]: e.target.value })}
                    />
                  </div>
                ))}
              </div>
            )}

            <Input placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPayDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Save Payment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Allocate Existing Advance Dialog */}
      <Dialog open={!!allocAdvanceTarget} onOpenChange={(o) => !o && setAllocAdvanceTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Allocate Advance — {allocAdvanceTarget?.receipt_number}</DialogTitle>
            <DialogDescription>Unallocated balance: {formatCurrency(allocAdvanceTarget?.unallocated_amount || 0)}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {openInvoices.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between text-xs gap-2">
                <span><strong>{inv.invoice_number}</strong> ({inv.customer_name}, Due {formatCurrency(inv.balance_due)})</span>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  className="w-28 text-right h-8"
                  value={advanceAllocMap[inv.id] || ""}
                  onChange={(e) => setAdvanceAllocMap({ ...advanceAllocMap, [inv.id]: e.target.value })}
                />
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAllocAdvanceTarget(null)}>Cancel</Button>
              <Button onClick={async () => {
                const payload = Object.entries(advanceAllocMap).filter(([, v]) => Number(v) > 0).map(([invoice_id, v]) => ({ invoice_id, amount: Number(v) }));
                await paymentsApi.allocateAdvance(allocAdvanceTarget.id, payload);
                toast.success("Advance allocated");
                setAllocAdvanceTarget(null);
                loadAll();
              }}>Allocate</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Payment Receipt Preview */}
      <Dialog open={!!receiptModal} onOpenChange={(o) => !o && setReceiptModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span>Payment Receipt {receiptModal?.receipt_number}</span>
              <Button size="sm" onClick={() => window.print()}><Printer className="h-4 w-4 mr-1" /> Print</Button>
            </DialogTitle>
          </DialogHeader>
          {receiptModal && (
            <div className="space-y-3 p-4 border rounded-lg text-sm">
              <div className="flex justify-between"><span>Customer:</span><strong>{receiptModal.customer_name}</strong></div>
              <div className="flex justify-between"><span>Date:</span><span>{receiptModal.payment_date}</span></div>
              <div className="flex justify-between"><span>Mode:</span><span>{receiptModal.payment_mode} {receiptModal.reference_no ? `(${receiptModal.reference_no})` : ""}</span></div>
              <div className="flex justify-between text-base font-bold border-t pt-2"><span>Amount Paid:</span><span>{formatCurrency(receiptModal.amount)}</span></div>
              {(receiptModal.allocations || []).length > 0 && (
                <div className="pt-2 border-t text-xs space-y-1">
                  <div className="font-semibold">Allocated Invoices:</div>
                  {receiptModal.allocations.map((a: any) => (
                    <div key={a.id} className="flex justify-between"><span>{a.invoice_number}</span><span>{formatCurrency(a.amount)}</span></div>
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Payments;
