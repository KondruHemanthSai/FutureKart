import { useCallback, useEffect, useState } from "react";
import { accountingApi, customersApi, invoicesApi, ordersApi } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { QrCodeSvg } from "@/components/QrCodeSvg";
import {
  Landmark,
  Repeat,
  Link2,
  Receipt,
  FileSpreadsheet,
  Download,
  Play,
  QrCode,
  ShieldCheck,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

async function computeHmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const Accounting = () => {
  const paymentSimulationEnabled = import.meta.env.DEV;
  const [statements, setStatements] = useState<any>(null);
  const [recurring, setRecurring] = useState<any[]>([]);
  const [paymentLinks, setPaymentLinks] = useState<any[]>([]);
  const [bankTx, setBankTx] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Forms
  const [recForm, setRecForm] = useState({
    profile_name: "",
    customer_id: "",
    customer_name: "",
    frequency: "MONTHLY",
    next_run_date: new Date().toISOString().slice(0, 10),
    product_name: "Monthly Retainer Service",
    quantity: 1,
    unit_price: 2500,
    tax_rate: 18,
  });

  const [selectedOrders, setSelectedOrders] = useState<string[]>([]);
  const [linkInvoiceId, setLinkInvoiceId] = useState("");
  const [gatewayProvider, setGatewayProvider] = useState("RAZORPAY_SIM");
  const [checkoutModal, setCheckoutModal] = useState<{ link: any; upi_uri: string } | null>(null);
  const [qrModal, setQrModal] = useState<{ invoice_number: string; amount: number; upi_uri: string } | null>(null);
  const [webhookSecret, setWebhookSecret] = useState(import.meta.env.DEV ? "FutureKartLocalDevWebhookOnly-rotate-before-deployment-2026" : "");

  const [csvText, setCsvText] = useState(
    `${new Date().toISOString().slice(0, 10)},NEFT Payment Settlement,UTR-994812,CREDIT,1180.00`
  );

  const [newCatName, setNewCatName] = useState("");
  const [expForm, setExpForm] = useState({
    title: "",
    category_name: "General",
    vendor_name: "",
    amount: "",
    tax_amount: "0",
    payment_mode: "BANK_TRANSFER",
    expense_date: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [st, rec, pl, bt, ex, cats, invs, ords, custs] = await Promise.all([
        accountingApi.getFinancialStatements(),
        accountingApi.listRecurring(),
        accountingApi.listPaymentLinks(),
        accountingApi.listBankTransactions(),
        accountingApi.listExpenses(),
        accountingApi.listExpenseCategories(),
        invoicesApi.list(),
        ordersApi.getOrders(),
        customersApi.list(),
      ]);
      setStatements(st);
      setRecurring(rec);
      setPaymentLinks(pl);
      setBankTx(bt);
      setExpenses(ex);
      setCategories(cats);
      setInvoices(invs);
      setOrders(ords);
      setCustomers(custs);
    } catch (err: any) {
      toast.error(err.message || "Failed to load accounting workspace");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const downloadTextFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportTally = async () => {
    try {
      const xml = await accountingApi.exportTallyXml();
      downloadTextFile(xml, "futurekart-tally-vouchers.xml", "application/xml");
      toast.success("Downloaded Tally XML vouchers");
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleExportZoho = async () => {
    try {
      const csv = await accountingApi.exportZohoCsv();
      downloadTextFile(csv, "futurekart-zoho-invoices.csv", "text/csv");
      toast.success("Downloaded Zoho CSV export");
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCreateRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recForm.profile_name.trim() || !recForm.customer_name.trim()) {
      toast.error("Profile name and customer name are required");
      return;
    }
    try {
      await accountingApi.createRecurring({
        profile_name: recForm.profile_name,
        customer_id: recForm.customer_id || null,
        customer_name: recForm.customer_name,
        frequency: recForm.frequency,
        next_run_date: recForm.next_run_date,
        items: [
          {
            product_name: recForm.product_name,
            quantity: Number(recForm.quantity),
            unit_price: Number(recForm.unit_price),
            tax_rate: Number(recForm.tax_rate),
          },
        ],
      });
      toast.success("Recurring invoice schedule created");
      setRecForm((p) => ({ ...p, profile_name: "" }));
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleRunDueRecurring = async () => {
    try {
      const res = await accountingApi.runDueRecurring();
      toast.success(`Generated ${res.generated_count} due recurring invoice(s)`);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleBulkInvoices = async () => {
    if (selectedOrders.length === 0) return toast.error("Select at least one uninvoiced order");
    try {
      const res = await accountingApi.bulkGenerateInvoices(selectedOrders);
      toast.success(`Generated ${res.generated_count} GST invoice(s)`);
      setSelectedOrders([]);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCreatePaymentLink = async () => {
    if (!linkInvoiceId) return toast.error("Select an unpaid invoice");
    try {
      await accountingApi.createPaymentLink(linkInvoiceId, gatewayProvider);
      toast.success("Payment link created");
      setLinkInvoiceId("");
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleOpenCheckout = async (token: string) => {
    try {
      const data = await accountingApi.inspectPaymentLink(token);
      setCheckoutModal(data);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCompleteCheckout = async () => {
    if (!checkoutModal || !paymentSimulationEnabled) return;
    try {
      await accountingApi.completePaymentLink(checkoutModal.link.link_token, "UPI");
      toast.success("Payment confirmed and invoice settled");
      setCheckoutModal(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleSimulateWebhook = async (token: string) => {
    if (!paymentSimulationEnabled) return;
    try {
      const raw = JSON.stringify({ link_token: token, transaction_id: `WH-${Date.now()}` });
      const sig = await computeHmacSha256Hex(webhookSecret, raw);
      await accountingApi.triggerWebhook(raw, sig);
      toast.success("HMAC-SHA256 webhook verified & reconciled");
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleImportBank = async () => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const rows = lines
      .map((line) => {
        const parts = line.split(",").map((p) => p.trim());
        if (parts.length < 5) return null;
        return {
          tx_date: parts[0],
          description: parts[1],
          reference_no: parts[2],
          tx_type: parts[3].toUpperCase(),
          amount: Number(parts[4]),
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null && Number.isFinite(r.amount) && r.amount > 0);
    if (rows.length === 0) return toast.error("Provide valid CSV rows: YYYY-MM-DD,Desc,Ref,CREDIT,Amount");
    try {
      const res = await accountingApi.importBankTransactions(rows);
      toast.success(`Imported ${res.imported_count} bank transaction(s)`);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleAutoReconcile = async () => {
    try {
      const res = await accountingApi.autoReconcileBank();
      toast.success(`Matched & reconciled ${res.matched_count} transaction(s)`);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleAddCategory = async () => {
    if (!newCatName.trim()) return;
    try {
      await accountingApi.createExpenseCategory(newCatName.trim());
      setNewCatName("");
      toast.success("Expense category added");
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expForm.title.trim() || Number(expForm.amount) <= 0) {
      return toast.error("Enter expense title and amount");
    }
    try {
      await accountingApi.createExpense({
        ...expForm,
        amount: Number(expForm.amount),
        tax_amount: Number(expForm.tax_amount || 0),
      });
      toast.success("Expense recorded");
      setExpForm((p) => ({ ...p, title: "", vendor_name: "", amount: "", tax_amount: "0", notes: "" }));
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const openUpiQr = async (invoiceId: string) => {
    try {
      const data = await accountingApi.getUpiQr(invoiceId);
      setQrModal(data);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const pl = statements?.profit_and_loss || {};
  const cf = statements?.cash_flow || {};
  const tax = statements?.tax_summary || {};
  const ar = statements?.ar_ageing || {};
  const ap = statements?.ap_ageing || {};
  const uninvoicedOrders = orders.filter((o) => !o.invoice_id && o.status !== "cancelled");
  const openInvoices = invoices.filter((i) => i.doc_type === "SALES" && i.status !== "DRAFT" && i.status !== "CANCELLED" && Number(i.balance_due) > 0.01);

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Landmark className="h-7 w-7 text-primary" />
            Advanced Billing & Accounting
          </h1>
          <p className="text-muted-foreground text-sm">
            Recurring invoices, payment links, bank reconciliation, expenses, P&amp;L, GST filing &amp; Tally/Zoho exports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleExportTally}>
            <Download className="h-4 w-4 mr-1.5" /> Tally XML
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportZoho}>
            <Download className="h-4 w-4 mr-1.5" /> Zoho CSV
          </Button>
          <Button variant="outline" size="sm" onClick={loadAll} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </div>

      <Tabs defaultValue="statements" className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="statements">P&amp;L, Cash Flow &amp; Tax</TabsTrigger>
          <TabsTrigger value="recurring">Recurring &amp; Bulk Billing</TabsTrigger>
          <TabsTrigger value="links">Payment Links &amp; Webhooks</TabsTrigger>
          <TabsTrigger value="bank">Bank Reconciliation</TabsTrigger>
          <TabsTrigger value="expenses">Expenses</TabsTrigger>
          <TabsTrigger value="compliance">E-Invoice, E-Way &amp; UPI QR</TabsTrigger>
        </TabsList>

        {/* 1. FINANCIAL STATEMENTS */}
        <TabsContent value="statements" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Profit &amp; Loss Statement</CardTitle>
                <CardDescription>Accrual basis summary</CardDescription>
              </CardHeader>
              <CardContent className="space-y-1.5 text-sm">
                <div className="flex justify-between"><span>Sales Revenue</span><span className="font-semibold">₹{Number(pl.sales_revenue || 0).toFixed(2)}</span></div>
                <div className="flex justify-between"><span>Purchase COGS</span><span>₹{Number(pl.purchase_cogs || 0).toFixed(2)}</span></div>
                <div className="flex justify-between border-t pt-1"><span>Gross Profit</span><span className="font-medium">₹{Number(pl.gross_profit || 0).toFixed(2)}</span></div>
                <div className="flex justify-between"><span>Operating Expenses</span><span>₹{Number(pl.operating_expenses || 0).toFixed(2)}</span></div>
                <div className="flex justify-between border-t pt-1 font-bold text-base">
                  <span>Net Profit</span>
                  <span className={Number(pl.net_profit || 0) >= 0 ? "text-emerald-600" : "text-destructive"}>
                    ₹{Number(pl.net_profit || 0).toFixed(2)}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Cash Flow Statement</CardTitle>
                <CardDescription>Actual receipts vs payouts</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between"><span>Cash Inflow (Customer Receipts)</span><span className="text-emerald-600 font-semibold">₹{Number(cf.cash_inflow || 0).toFixed(2)}</span></div>
                <div className="flex justify-between"><span>Cash Outflow (Suppliers + Expenses)</span><span className="text-rose-600 font-semibold">₹{Number(cf.cash_outflow || 0).toFixed(2)}</span></div>
                <div className="flex justify-between border-t pt-2 font-bold text-base">
                  <span>Net Cash Flow</span>
                  <span>₹{Number(cf.net_cash_flow || 0).toFixed(2)}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">GST Tax Summary</CardTitle>
                <CardDescription>Output Liability vs ITC</CardDescription>
              </CardHeader>
              <CardContent className="space-y-1.5 text-sm">
                <div className="flex justify-between"><span>Output CGST / SGST / IGST</span><span>₹{Number(tax.output_cgst || 0).toFixed(0)} / ₹{Number(tax.output_sgst || 0).toFixed(0)} / ₹{Number(tax.output_igst || 0).toFixed(0)}</span></div>
                <div className="flex justify-between"><span>Total Output GST</span><span className="font-semibold">₹{Number(tax.total_output_gst || 0).toFixed(2)}</span></div>
                <div className="flex justify-between"><span>Input Tax Credit (ITC)</span><span className="text-emerald-600">-₹{Number(tax.input_tax_credit || 0).toFixed(2)}</span></div>
                <div className="flex justify-between border-t pt-1 font-bold text-base">
                  <span>Net GST Payable</span>
                  <span>₹{Number(tax.net_gst_payable || 0).toFixed(2)}</span>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {[
              { title: "Accounts Receivable (AR) Ageing", data: ar },
              { title: "Accounts Payable (AP) Ageing", data: ap },
            ].map((blk) => (
              <Card key={blk.title}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{blk.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Current</TableHead>
                        <TableHead>1-30 Days</TableHead>
                        <TableHead>31-60 Days</TableHead>
                        <TableHead>61-90 Days</TableHead>
                        <TableHead>90+ Days</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell>₹{Number(blk.data.current || 0).toFixed(2)}</TableCell>
                        <TableCell>₹{Number(blk.data.d_1_30 || 0).toFixed(2)}</TableCell>
                        <TableCell>₹{Number(blk.data.d_31_60 || 0).toFixed(2)}</TableCell>
                        <TableCell>₹{Number(blk.data.d_61_90 || 0).toFixed(2)}</TableCell>
                        <TableCell className="text-destructive font-semibold">₹{Number(blk.data.d_90_plus || 0).toFixed(2)}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* 2. RECURRING & BULK BILLING */}
        <TabsContent value="recurring" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2"><Repeat className="h-4 w-4" /> Create Recurring Invoice Profile</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateRecurring} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Profile Name</Label>
                      <Input value={recForm.profile_name} onChange={(e) => setRecForm((p) => ({ ...p, profile_name: e.target.value }))} placeholder="Monthly AMC Plan" />
                    </div>
                    <div>
                      <Label>Customer</Label>
                      <Select
                        value={recForm.customer_id}
                        onValueChange={(v) => {
                          const c = customers.find((x) => x.id === v);
                          setRecForm((p) => ({ ...p, customer_id: v, customer_name: c?.name || p.customer_name }));
                        }}
                      >
                        <SelectTrigger><SelectValue placeholder="Choose or type below" /></SelectTrigger>
                        <SelectContent>
                          {customers.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <Label>Customer Name</Label>
                      <Input value={recForm.customer_name} onChange={(e) => setRecForm((p) => ({ ...p, customer_name: e.target.value }))} />
                    </div>
                    <div>
                      <Label>Frequency</Label>
                      <Select value={recForm.frequency} onValueChange={(v) => setRecForm((p) => ({ ...p, frequency: v }))}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="DAILY">Daily</SelectItem>
                          <SelectItem value="WEEKLY">Weekly</SelectItem>
                          <SelectItem value="MONTHLY">Monthly</SelectItem>
                          <SelectItem value="QUARTERLY">Quarterly</SelectItem>
                          <SelectItem value="YEARLY">Yearly</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Next Run Date</Label>
                      <Input type="date" value={recForm.next_run_date} onChange={(e) => setRecForm((p) => ({ ...p, next_run_date: e.target.value }))} />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <Label>Line Item</Label>
                      <Input value={recForm.product_name} onChange={(e) => setRecForm((p) => ({ ...p, product_name: e.target.value }))} />
                    </div>
                    <div>
                      <Label>Unit Price (₹)</Label>
                      <Input type="number" value={recForm.unit_price} onChange={(e) => setRecForm((p) => ({ ...p, unit_price: Number(e.target.value) }))} />
                    </div>
                    <div>
                      <Label>GST %</Label>
                      <Input type="number" value={recForm.tax_rate} onChange={(e) => setRecForm((p) => ({ ...p, tax_rate: Number(e.target.value) }))} />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit">Save Schedule</Button>
                    <Button type="button" variant="secondary" onClick={handleRunDueRecurring}>
                      <Play className="h-4 w-4 mr-1.5" /> Run Due Schedules Now
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2"><FileSpreadsheet className="h-4 w-4" /> Bulk Invoice Generation</CardTitle>
                <CardDescription>Select confirmed sales orders without an invoice ({uninvoicedOrders.length} eligible)</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="max-h-48 overflow-y-auto border rounded-lg divide-y">
                  {uninvoicedOrders.length === 0 && <p className="p-4 text-xs text-muted-foreground">All active orders already have invoices.</p>}
                  {uninvoicedOrders.map((o) => (
                    <label key={o.id} className="flex items-center justify-between p-2.5 text-sm cursor-pointer hover:bg-muted/40">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedOrders.includes(o.id)}
                          onChange={(e) =>
                            setSelectedOrders((prev) =>
                              e.target.checked ? [...prev, o.id] : prev.filter((id) => id !== o.id)
                            )
                          }
                        />
                        <span>Order #{o.order_number} • {o.customer_name || "Walk-in"}</span>
                      </span>
                      <span className="font-semibold">₹{Number(o.total || 0).toFixed(2)}</span>
                    </label>
                  ))}
                </div>
                <Button onClick={handleBulkInvoices} disabled={selectedOrders.length === 0}>
                  Generate {selectedOrders.length} Invoice(s)
                </Button>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle className="text-base">Recurring Invoice Schedules</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Profile</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Frequency</TableHead>
                    <TableHead>Next Run</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recurring.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.profile_name}</TableCell>
                      <TableCell>{r.customer_name}</TableCell>
                      <TableCell><Badge variant="outline">{r.frequency}</Badge></TableCell>
                      <TableCell>{r.next_run_date}</TableCell>
                      <TableCell>₹{Number(r.total_amount || 0).toFixed(2)}</TableCell>
                      <TableCell><Badge variant={r.is_active ? "default" : "secondary"}>{r.is_active ? "ACTIVE" : "PAUSED"}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" onClick={async () => { await accountingApi.toggleRecurring(r.id); loadAll(); }}>
                          {r.is_active ? "Pause" : "Resume"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. PAYMENT LINKS & WEBHOOKS */}
        <TabsContent value="links" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Link2 className="h-4 w-4" /> Payment links</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-end gap-3">
              {!paymentSimulationEnabled && <p className="w-full text-sm text-muted-foreground">A verified payment provider is not configured. Payment simulation is available in local development only.</p>}
              <div className="min-w-[240px]">
                <Label>Unpaid Invoice</Label>
                <Select value={linkInvoiceId} onValueChange={setLinkInvoiceId}>
                  <SelectTrigger><SelectValue placeholder="Choose unpaid invoice" /></SelectTrigger>
                  <SelectContent>
                    {openInvoices.map((inv) => (
                      <SelectItem key={inv.id} value={inv.id}>
                        {inv.invoice_number} — {inv.customer_name} (₹{Number(inv.balance_due).toFixed(2)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="w-44">
                <Label>Gateway</Label>
                <Select value={gatewayProvider} onValueChange={setGatewayProvider}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RAZORPAY_SIM">Razorpay Sim</SelectItem>
                    <SelectItem value="STRIPE_SIM">Stripe Sim</SelectItem>
                    <SelectItem value="CASHFREE_SIM">Cashfree Sim</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={handleCreatePaymentLink} disabled={!paymentSimulationEnabled}>Create Payment Link</Button>
              {paymentSimulationEnabled && <div className="min-w-[220px]">
                <Label>Webhook Secret (HMAC-SHA256)</Label>
                <Input value={webhookSecret} onChange={(e) => setWebhookSecret(e.target.value)} />
              </div>}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice #</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Gateway</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paymentLinks.map((pl) => (
                    <TableRow key={pl.id}>
                      <TableCell className="font-medium">{pl.invoice_number}</TableCell>
                      <TableCell>{pl.customer_name}</TableCell>
                      <TableCell>₹{Number(pl.amount).toFixed(2)}</TableCell>
                      <TableCell>{pl.gateway_provider}</TableCell>
                      <TableCell><Badge variant={pl.status === "PAID" ? "default" : "secondary"}>{pl.status}</Badge></TableCell>
                      <TableCell className="text-right space-x-2">
                        {pl.status !== "PAID" && paymentSimulationEnabled && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => handleOpenCheckout(pl.link_token)}>
                              Pay Checkout
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => handleSimulateWebhook(pl.link_token)}>
                              Verify Webhook
                            </Button>
                          </>
                        )}
                        {pl.status !== "PAID" && !paymentSimulationEnabled && <span className="text-xs text-muted-foreground">Provider required</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. BANK RECONCILIATION */}
        <TabsContent value="bank" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Import Bank Statement &amp; Auto-Reconcile</CardTitle>
              <CardDescription>Format: YYYY-MM-DD,Description,ReferenceNo,CREDIT|DEBIT,Amount</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <textarea
                rows={4}
                className="w-full p-2.5 text-xs font-mono border rounded-md bg-background"
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
              />
              <div className="flex gap-2">
                <Button onClick={handleImportBank}>Import Statement Rows</Button>
                <Button variant="secondary" onClick={handleAutoReconcile}>Auto-Reconcile Matches</Button>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Matched Invoice</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bankTx.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell>{b.tx_date}</TableCell>
                      <TableCell>{b.description}</TableCell>
                      <TableCell className="font-mono text-xs">{b.reference_no || "—"}</TableCell>
                      <TableCell><Badge variant="outline">{b.tx_type}</Badge></TableCell>
                      <TableCell>₹{Number(b.amount).toFixed(2)}</TableCell>
                      <TableCell>
                        {b.reconciled ? <Badge>{b.matched_invoice_number}</Badge> : <span className="text-muted-foreground text-xs">Unmatched</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. EXPENSES */}
        <TabsContent value="expenses" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><Receipt className="h-4 w-4" /> Record Business Expense</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={handleCreateExpense} className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <Label>Title</Label>
                    <Input value={expForm.title} onChange={(e) => setExpForm((p) => ({ ...p, title: e.target.value }))} placeholder="Warehouse Rent" />
                  </div>
                  <div>
                    <Label>Category</Label>
                    <Select value={expForm.category_name} onValueChange={(v) => setExpForm((p) => ({ ...p, category_name: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="General">General</SelectItem>
                        <SelectItem value="Rent">Rent</SelectItem>
                        <SelectItem value="Fuel & Fleet">Fuel &amp; Fleet</SelectItem>
                        <SelectItem value="Utilities">Utilities</SelectItem>
                        {categories.map((c) => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Vendor</Label>
                    <Input value={expForm.vendor_name} onChange={(e) => setExpForm((p) => ({ ...p, vendor_name: e.target.value }))} />
                  </div>
                  <div>
                    <Label>Amount (₹)</Label>
                    <Input type="number" step="0.01" value={expForm.amount} onChange={(e) => setExpForm((p) => ({ ...p, amount: e.target.value }))} />
                  </div>
                  <div>
                    <Label>GST Input Tax (₹)</Label>
                    <Input type="number" step="0.01" value={expForm.tax_amount} onChange={(e) => setExpForm((p) => ({ ...p, tax_amount: e.target.value }))} />
                  </div>
                  <div>
                    <Label>Date</Label>
                    <Input type="date" value={expForm.expense_date} onChange={(e) => setExpForm((p) => ({ ...p, expense_date: e.target.value }))} />
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <Button type="submit">Save Expense</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Expense Categories</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-2">
                  <Input placeholder="New Category Name" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} />
                  <Button type="button" onClick={handleAddCategory}>Add</Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((c) => <Badge key={c.id} variant="outline">{c.name}</Badge>)}
                </div>
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Vendor</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Input GST</TableHead>
                    <TableHead className="text-right">Delete</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expenses.map((ex) => (
                    <TableRow key={ex.id}>
                      <TableCell>{ex.expense_date}</TableCell>
                      <TableCell className="font-medium">{ex.title}</TableCell>
                      <TableCell><Badge variant="outline">{ex.category_name}</Badge></TableCell>
                      <TableCell>{ex.vendor_name || "—"}</TableCell>
                      <TableCell>₹{Number(ex.amount).toFixed(2)}</TableCell>
                      <TableCell>₹{Number(ex.tax_amount || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right">
                        <Button size="icon" variant="ghost" onClick={async () => { await accountingApi.deleteExpense(ex.id); loadAll(); }}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. E-INVOICE, E-WAY & UPI QR */}
        <TabsContent value="compliance" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> E-Invoice IRN, E-Way Bill, Custom Templates &amp; UPI QR</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice #</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Template</TableHead>
                    <TableHead>IRN Status</TableHead>
                    <TableHead>E-Way Bill</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.filter((i) => i.status !== "DRAFT").map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-medium">{inv.invoice_number}</TableCell>
                      <TableCell>{inv.customer_name}</TableCell>
                      <TableCell>
                        <Select
                          value={inv.template_name || "MODERN"}
                          onValueChange={async (tpl) => {
                            await accountingApi.setInvoiceTemplate(inv.id, tpl);
                            toast.success(`Template switched to ${tpl}`);
                            loadAll();
                          }}
                        >
                          <SelectTrigger className="w-28 h-8"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="MODERN">Modern</SelectItem>
                            <SelectItem value="CLASSIC">Classic</SelectItem>
                            <SelectItem value="THERMAL">Thermal</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {inv.irn_number ? `${inv.irn_number.slice(0, 14)}...` : "Pending"}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{inv.eway_bill_number || "—"}</TableCell>
                      <TableCell className="text-right space-x-1.5">
                        <Button size="sm" variant="outline" onClick={() => openUpiQr(inv.id)}>
                          <QrCode className="h-3.5 w-3.5 mr-1" /> UPI QR
                        </Button>
                        {!inv.irn_number && (
                          <Button size="sm" variant="secondary" disabled title="Government provider unavailable">
                            IRN unavailable
                          </Button>
                        )}
                        {!inv.eway_bill_number && (
                          <Button size="sm" variant="secondary" disabled title="Government provider unavailable">
                            E-way bill unavailable
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Gateway Checkout Simulator Modal */}
      <Dialog open={!!checkoutModal} onOpenChange={(o) => !o && setCheckoutModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gateway Payment Checkout</DialogTitle>
            <DialogDescription>
              Invoice {checkoutModal?.link?.invoice_number} • ₹{Number(checkoutModal?.link?.amount || 0).toFixed(2)}
            </DialogDescription>
          </DialogHeader>
          {checkoutModal && (
            <div className="space-y-4">
              <QrCodeSvg value={checkoutModal.upi_uri} label={`Pay ₹${Number(checkoutModal.link.amount).toFixed(2)} via UPI`} />
              <Button className="w-full" onClick={handleCompleteCheckout}>Confirm &amp; Mark Paid</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* UPI QR Modal */}
      <Dialog open={!!qrModal} onOpenChange={(o) => !o && setQrModal(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>UPI QR • {qrModal?.invoice_number}</DialogTitle>
            <DialogDescription>Scan with any UPI app to pay ₹{Number(qrModal?.amount || 0).toFixed(2)}</DialogDescription>
          </DialogHeader>
          {qrModal && <QrCodeSvg value={qrModal.upi_uri} label={`Amount Due: ₹${Number(qrModal.amount).toFixed(2)}`} />}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Accounting;
