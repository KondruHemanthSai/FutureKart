import { useCallback, useEffect, useState } from "react";
import { accountingApi, customersApi, hasPermission, inventoryApi, invoicesApi } from "@/lib/api";
import { QrCodeSvg } from "@/components/QrCodeSvg";
import { RecordNotesPanel } from "@/components/RecordNotesPanel";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ErrorState, TableSkeleton } from "@/components/PageState";
import { PageHeader } from "@/components/saas/PageHeader";
import { DataToolbar } from "@/components/saas/DataToolbar";
import { StatusBadge } from "@/components/saas/StatusBadge";
import { FormSection } from "@/components/saas/FormSection";
import { formatCurrency } from "@/lib/utils";
import {
  FileText, Plus, Printer, Download, Share2, Copy, CheckCircle2, Ban, ArrowRightLeft, Edit, QrCode, ShieldCheck, MoreHorizontal,
} from "lucide-react";
import { toast } from "sonner";

const EMPTY_LINE = {
  product_id: "",
  product_name: "",
  hsn_sac_code: "",
  quantity: 1,
  unit_price: 0,
  discount_type: "FLAT",
  discount_value: 0,
  tax_rate: 5,
  tax_exempt: false,
};

const Invoices = () => {
  const canEdit = hasPermission("billing:create");
  const [invoices, setInvoices] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [docTypeFilter, setDocTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    doc_type: "SALES",
    parent_invoice_id: "",
    customer_id: "",
    customer_name: "Walk-in Customer",
    customer_gstin: "",
    billing_address: "",
    shipping_address: "",
    place_of_supply: "",
    supply_type: "INTRA_STATE",
    tax_mode: "EXCLUSIVE",
    invoice_discount_amount: "0",
    shipping_charges: "0",
    additional_charges: "0",
    auto_round_off: true,
    issue_date: new Date().toISOString().slice(0, 10),
    due_date: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
    payment_terms: "Net 15",
    terms_and_conditions: "Goods once sold will not be taken back. Subject to local jurisdiction.",
    notes: "",
  });
  const [lines, setLines] = useState<any[]>([{ ...EMPTY_LINE }]);

  const [detail, setDetail] = useState<any>(null);
  const [upiQr, setUpiQr] = useState<{ invoice_number: string; amount: number; upi_uri: string } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [invs, cs, ps] = await Promise.all([
        invoicesApi.list({
          docType: docTypeFilter,
          status: statusFilter,
          search: search || undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
        }),
        customersApi.list({ archived: false }).catch(() => []),
        inventoryApi.getProducts(),
      ]);
      setInvoices(invs);
      setCustomers(cs);
      setProducts(ps);
    } catch (err: any) {
      setError(err.message || "Failed to load invoices");
    } finally {
      setLoading(false);
    }
  }, [docTypeFilter, statusFilter, search, fromDate, toDate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreate = (docType = "SALES", parentInv?: any) => {
    setEditingId(null);
    setForm({
      doc_type: docType,
      parent_invoice_id: parentInv?.id || "",
      customer_id: parentInv?.customer_id || "",
      customer_name: parentInv?.customer_name || "Walk-in Customer",
      customer_gstin: parentInv?.customer_gstin || "",
      billing_address: parentInv?.billing_address || "",
      shipping_address: parentInv?.shipping_address || "",
      place_of_supply: parentInv?.place_of_supply || "",
      supply_type: parentInv?.supply_type || "INTRA_STATE",
      tax_mode: parentInv?.tax_mode || "EXCLUSIVE",
      invoice_discount_amount: "0",
      shipping_charges: "0",
      additional_charges: "0",
      auto_round_off: true,
      issue_date: new Date().toISOString().slice(0, 10),
      due_date: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
      payment_terms: "Net 15",
      terms_and_conditions: "Goods once sold will not be taken back.",
      notes: parentInv ? `Against Invoice ${parentInv.invoice_number}` : "",
    });
    setLines(
      parentInv?.items?.length
        ? parentInv.items.map((i: any) => ({
            product_id: i.product_id || "",
            product_name: i.product_name,
            hsn_sac_code: i.hsn_sac_code || "",
            quantity: i.quantity,
            unit_price: i.unit_price,
            discount_type: i.discount_type || "FLAT",
            discount_value: i.discount_value || 0,
            tax_rate: i.tax_rate ?? 5,
            tax_exempt: Boolean(i.tax_exempt),
          }))
        : [{ ...EMPTY_LINE }]
    );
    setEditorOpen(true);
  };

  const openEditDraft = async (inv: any) => {
    setEditingId(inv.id);
    const det = await invoicesApi.getDetail(inv.id);
    const src = det.invoice;
    setForm({
      doc_type: src.doc_type,
      parent_invoice_id: src.parent_invoice_id || "",
      customer_id: src.customer_id || "",
      customer_name: src.customer_name || "Walk-in Customer",
      customer_gstin: src.customer_gstin || "",
      billing_address: src.billing_address || "",
      shipping_address: src.shipping_address || "",
      place_of_supply: src.place_of_supply || "",
      supply_type: src.supply_type || "INTRA_STATE",
      tax_mode: src.tax_mode || "EXCLUSIVE",
      invoice_discount_amount: String(src.invoice_discount_amount ?? 0),
      shipping_charges: String(src.shipping_charges ?? 0),
      additional_charges: String(src.additional_charges ?? 0),
      auto_round_off: src.round_off_amount !== 0,
      issue_date: src.issue_date || new Date().toISOString().slice(0, 10),
      due_date: src.due_date || "",
      payment_terms: src.payment_terms || "",
      terms_and_conditions: src.terms_and_conditions || "",
      notes: src.notes || "",
    });
    setLines(
      (det.items || []).map((i: any) => ({
        product_id: i.product_id || "",
        product_name: i.product_name,
        hsn_sac_code: i.hsn_sac_code || "",
        quantity: i.quantity,
        unit_price: i.unit_price,
        discount_type: i.discount_type || "FLAT",
        discount_value: i.discount_value || 0,
        tax_rate: i.tax_rate ?? 5,
        tax_exempt: Boolean(i.tax_exempt),
      }))
    );
    setEditorOpen(true);
  };

  const handleSave = async (finalize: boolean) => {
    const validLines = lines.filter((l) => l.product_name && l.quantity > 0 && l.unit_price > 0);
    if (validLines.length === 0) {
      toast.error("Add at least one valid line item");
      return;
    }
    const payload = {
      ...form,
      customer_id: form.customer_id || null,
      parent_invoice_id: form.parent_invoice_id || null,
      invoice_discount_amount: Number(form.invoice_discount_amount || 0),
      shipping_charges: Number(form.shipping_charges || 0),
      additional_charges: Number(form.additional_charges || 0),
      issue_now: finalize,
      items: validLines,
    };
    try {
      if (editingId) {
        await invoicesApi.updateDraft(editingId, payload);
        if (finalize) await invoicesApi.finalize(editingId);
        toast.success(finalize ? "Invoice finalized & locked" : "Draft saved");
      } else {
        await invoicesApi.create(payload);
        toast.success(finalize ? "Invoice issued & locked" : "Draft saved");
      }
      setEditorOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const invoiceHtml = (det: any) => {
    const inv = det.invoice;
    const biz = det.business || {};
    const escape = (value: unknown) =>
      String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(inv.invoice_number)}</title>
    <style>body{font-family:Arial,sans-serif;padding:32px;max-width:800px;margin:auto}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background:#f5f5f5}.right{text-align:right}</style>
    </head><body>
    <h2>${escape(biz.company_name || "FutureKart Store")} — ${escape(inv.doc_type)}</h2>
    <p>GSTIN: ${escape(biz.gstin || "N/A")} | Invoice #: <strong>${escape(inv.invoice_number)}</strong> | Date: ${escape(inv.issue_date)} | Due: ${escape(inv.due_date || "—")}</p>
    <p><strong>Bill To:</strong> ${escape(inv.customer_name)} ${inv.customer_gstin ? `(GSTIN: ${escape(inv.customer_gstin)})` : ""}</p>
    <table><thead><tr><th>Item</th><th>HSN/SAC</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Disc</th><th class="right">Tax</th><th class="right">Total</th></tr></thead>
    <tbody>${(det.items || []).map((i: any) => `<tr><td>${escape(i.product_name)}</td><td>${escape(i.hsn_sac_code || "—")}</td><td class="right">${escape(i.quantity)}</td><td class="right">${escape(i.unit_price)}</td><td class="right">${escape(i.discount_amount)}</td><td class="right">${(i.cgst_amount + i.sgst_amount + i.igst_amount).toFixed(2)}</td><td class="right">${i.line_total.toFixed(2)}</td></tr>`).join("")}</tbody></table>
    <div class="right"><p>Subtotal: ₹${inv.subtotal.toFixed(2)}</p><p>CGST: ₹${inv.cgst_amount.toFixed(2)} | SGST: ₹${inv.sgst_amount.toFixed(2)} | IGST: ₹${inv.igst_amount.toFixed(2)}</p><p>Round Off: ₹${inv.round_off_amount.toFixed(2)}</p><h3>Grand Total: ₹${inv.total_amount.toFixed(2)}</h3></div>
    </body></html>`;
  };

  const handlePrint = (det: any) => {
    const frame = document.createElement("iframe");
    frame.title = "Invoice print document";
    Object.assign(frame.style, { position: "fixed", width: "1px", height: "1px", opacity: "0", pointerEvents: "none" });
    frame.onload = () => {
      const printWindow = frame.contentWindow;
      if (!printWindow) { frame.remove(); return; }
      printWindow.addEventListener("afterprint", () => frame.remove(), { once: true });
      printWindow.print();
    };
    frame.srcdoc = invoiceHtml(det);
    document.body.append(frame);
  };

  const handleDownloadHtml = (det: any) => {
    const blob = new Blob([invoiceHtml(det)], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${det.invoice.invoice_number.replace(/\//g, "-")}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <PageHeader
        title="Invoices & GST Billing"
        description="Tax invoices, proforma estimates, credit/debit notes, E-Invoice IRN, E-Way Bill and UPI QR."
        breadcrumbs={[{ label: "Sales" }, { label: "Invoices" }]}
        actions={
          canEdit && (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">Other Documents</Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => openCreate("PROFORMA")}>Proforma Invoice</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openCreate("CREDIT_NOTE")}>Credit Note</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openCreate("DEBIT_NOTE")}>Debit Note</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button size="sm" onClick={() => openCreate("SALES")} className="gap-1.5">
                <Plus className="h-4 w-4" /> New Tax Invoice
              </Button>
            </>
          )
        }
      />

      <Card className="shadow-soft">
        <CardContent className="pt-5 space-y-4">
          <DataToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search invoice #, customer or GSTIN..."
            quickFilters={
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36 h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="DRAFT">Draft</SelectItem>
                  <SelectItem value="UNPAID">Unpaid</SelectItem>
                  <SelectItem value="PARTIAL">Partial</SelectItem>
                  <SelectItem value="PAID">Paid</SelectItem>
                  <SelectItem value="OVERDUE">Overdue</SelectItem>
                  <SelectItem value="CANCELLED">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            }
            advancedFilters={
              <div className="space-y-4">
                <div className="space-y-1">
                  <Label className="text-xs">Document Type</Label>
                  <Select value={docTypeFilter} onValueChange={setDocTypeFilter}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Document Types</SelectItem>
                      <SelectItem value="SALES">Sales Tax Invoice</SelectItem>
                      <SelectItem value="PROFORMA">Proforma</SelectItem>
                      <SelectItem value="CREDIT_NOTE">Credit Note</SelectItem>
                      <SelectItem value="DEBIT_NOTE">Debit Note</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Issue Date Range</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                    <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                  </div>
                </div>
              </div>
            }
          />

          {error ? (
            <ErrorState message={error} onRetry={loadAll} />
          ) : loading ? (
            <TableSkeleton rows={5} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice #</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Issue / Due</TableHead>
                  <TableHead className="text-right">Total (GST)</TableHead>
                  <TableHead className="text-right">Balance Due</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">No invoices found.</TableCell></TableRow>
                ) : (
                  invoices.map((inv) => (
                    <TableRow key={inv.id} className="cursor-pointer" onClick={async () => setDetail(await invoicesApi.getDetail(inv.id))}>
                      <TableCell className="font-mono font-medium text-xs">{inv.invoice_number}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{inv.doc_type.replace("_", " ")}</TableCell>
                      <TableCell>
                        <div className="font-medium text-sm">{inv.customer_name}</div>
                        {inv.customer_gstin && <div className="text-[11px] text-muted-foreground font-mono">{inv.customer_gstin}</div>}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <div>{inv.issue_date}</div>
                        <div>Due: {inv.due_date || "—"}</div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <div className="font-semibold">{formatCurrency(inv.total_amount)}</div>
                        <div className="text-[11px] text-muted-foreground">Tax {formatCurrency(inv.tax_amount)}</div>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(inv.balance_due)}</TableCell>
                      <TableCell><StatusBadge status={inv.status} /></TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={async () => setDetail(await invoicesApi.getDetail(inv.id))}>
                              <FileText className="h-3.5 w-3.5" /> Preview &amp; Compliance
                            </DropdownMenuItem>
                            {canEdit && inv.status === "DRAFT" && (
                              <>
                                <DropdownMenuItem onClick={() => openEditDraft(inv)}><Edit className="h-3.5 w-3.5" /> Edit Draft</DropdownMenuItem>
                                <DropdownMenuItem onClick={async () => { await invoicesApi.finalize(inv.id); toast.success("Finalized & Locked"); loadAll(); }}>
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Finalize &amp; Lock
                                </DropdownMenuItem>
                              </>
                            )}
                            {canEdit && inv.doc_type === "PROFORMA" && inv.status !== "CONVERTED" && inv.status !== "CANCELLED" && (
                              <DropdownMenuItem onClick={async () => { await invoicesApi.convertProforma(inv.id); toast.success("Converted to Sales Invoice"); loadAll(); }}>
                                <ArrowRightLeft className="h-3.5 w-3.5" /> Convert to Tax Invoice
                              </DropdownMenuItem>
                            )}
                            {canEdit && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={async () => {
                                  try { await invoicesApi.duplicate(inv.id); toast.success("Duplicated as Draft"); loadAll(); }
                                  catch (err: any) { toast.error(err.message || "Could not duplicate"); }
                                }}>
                                  <Copy className="h-3.5 w-3.5" /> Duplicate
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={async () => {
                                  const res = await invoicesApi.share(inv.id);
                                  navigator.clipboard?.writeText(res.share_path);
                                  toast.success(`Share link copied: ${res.share_path}`);
                                }}>
                                  <Share2 className="h-3.5 w-3.5" /> Copy Share Link
                                </DropdownMenuItem>
                                {inv.status !== "CANCELLED" && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem className="text-destructive" onClick={() => { setCancelTarget(inv); setCancelReason(""); }}>
                                      <Ban className="h-3.5 w-3.5" /> Cancel Invoice
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Clean Invoice Editor Dialog */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Draft Invoice" : `New ${form.doc_type.replace("_", " ")}`}</DialogTitle>
            <DialogDescription>Configure customer details and line items. Additional tax and charges are grouped below.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <FormSection title="Customer & Dates">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Customer</Label>
                  <Select
                    value={form.customer_id || "walkin"}
                    onValueChange={(v) => {
                      if (v === "walkin") setForm({ ...form, customer_id: "", customer_name: "Walk-in Customer" });
                      else {
                        const c = customers.find((x) => x.id === v);
                        setForm({
                          ...form,
                          customer_id: v,
                          customer_name: c?.name || "Customer",
                          customer_gstin: c?.gstin || "",
                          billing_address: c?.billing_address || "",
                          shipping_address: c?.shipping_address || c?.billing_address || "",
                          place_of_supply: c?.state_code || "",
                        });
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
                <div className="space-y-1"><Label className="text-xs">Customer Name *</Label><Input value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} /></div>
                <div className="space-y-1"><Label className="text-xs">Issue Date</Label><Input type="date" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} /></div>
                <div className="space-y-1"><Label className="text-xs">Due Date</Label><Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></div>
              </div>
            </FormSection>

            <FormSection title="Invoice Line Items">
              <div className="space-y-2">
                {lines.map((l, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center text-xs">
                    <div className="col-span-4">
                      <Select
                        value={l.product_id}
                        onValueChange={(pid) => {
                          const prod = products.find((p) => p.id === pid);
                          if (!prod) return;
                          setLines(lines.map((x, i) => i === idx ? {
                            ...x, product_id: pid, product_name: prod.name, hsn_sac_code: prod.hsn_sac_code || "",
                            unit_price: Number(prod.selling_price), tax_rate: Number(prod.tax_rate ?? 5), tax_exempt: Boolean(prod.tax_exempt),
                          } : x));
                        }}
                      >
                        <SelectTrigger><SelectValue placeholder="Product / Service" /></SelectTrigger>
                        <SelectContent>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} (₹{p.selling_price})</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <Input className="col-span-2" placeholder="HSN/SAC" value={l.hsn_sac_code} onChange={(e) => setLines(lines.map((x, i) => i === idx ? { ...x, hsn_sac_code: e.target.value } : x))} />
                    <Input className="col-span-1" type="number" min="1" value={l.quantity} onChange={(e) => setLines(lines.map((x, i) => i === idx ? { ...x, quantity: Number(e.target.value) } : x))} />
                    <Input className="col-span-2" type="number" step="0.01" min="0.01" value={l.unit_price} onChange={(e) => setLines(lines.map((x, i) => i === idx ? { ...x, unit_price: Number(e.target.value) } : x))} />
                    <Input className="col-span-1" type="number" step="0.01" min="0" placeholder="Disc" value={l.discount_value} onChange={(e) => setLines(lines.map((x, i) => i === idx ? { ...x, discount_value: Number(e.target.value) } : x))} />
                    <Input className="col-span-2" type="number" step="0.1" disabled={l.tax_exempt} value={l.tax_rate} onChange={(e) => setLines(lines.map((x, i) => i === idx ? { ...x, tax_rate: Number(e.target.value) } : x))} />
                  </div>
                ))}
                <Button type="button" size="sm" variant="outline" onClick={() => setLines([...lines, { ...EMPTY_LINE }])}>+ Add Line</Button>
              </div>
            </FormSection>

            <FormSection title="GST Settings, Discounts & Additional Charges" collapsible defaultOpen={false}>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">GST Supply Type</Label>
                  <Select value={form.supply_type} onValueChange={(v) => setForm({ ...form, supply_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INTRA_STATE">Intra-State (CGST + SGST)</SelectItem>
                      <SelectItem value="INTER_STATE">Inter-State (IGST)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Tax Pricing Mode</Label>
                  <Select value={form.tax_mode} onValueChange={(v) => setForm({ ...form, tax_mode: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EXCLUSIVE">Tax Exclusive</SelectItem>
                      <SelectItem value="INCLUSIVE">Tax Inclusive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1"><Label className="text-xs">Customer GSTIN</Label><Input value={form.customer_gstin} onChange={(e) => setForm({ ...form, customer_gstin: e.target.value.toUpperCase() })} /></div>
                <div className="space-y-1"><Label className="text-xs">Payment Terms</Label><Input value={form.payment_terms} onChange={(e) => setForm({ ...form, payment_terms: e.target.value })} /></div>
                <div className="space-y-1"><Label className="text-xs">Invoice Discount (₹)</Label><Input type="number" min="0" step="0.01" value={form.invoice_discount_amount} onChange={(e) => setForm({ ...form, invoice_discount_amount: e.target.value })} /></div>
                <div className="space-y-1"><Label className="text-xs">Shipping Charges (₹)</Label><Input type="number" min="0" step="0.01" value={form.shipping_charges} onChange={(e) => setForm({ ...form, shipping_charges: e.target.value })} /></div>
                <div className="space-y-1"><Label className="text-xs">Additional Charges (₹)</Label><Input type="number" min="0" step="0.01" value={form.additional_charges} onChange={(e) => setForm({ ...form, additional_charges: e.target.value })} /></div>
                <label className="text-xs flex items-center gap-2 pt-5 cursor-pointer">
                  <input type="checkbox" checked={form.auto_round_off} onChange={(e) => setForm({ ...form, auto_round_off: e.target.checked })} />
                  Auto Round-Off Total
                </label>
              </div>
              <Input placeholder="Notes / Custom Terms" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </FormSection>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditorOpen(false)}>Cancel</Button>
              <Button variant="secondary" onClick={() => handleSave(false)}>Save as Draft</Button>
              <Button onClick={() => handleSave(true)}>Finalize &amp; Issue</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Invoice Detail Side Drawer */}
      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent className="sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle className="flex items-center justify-between pr-6">
              <span>{detail?.invoice.doc_type} — {detail?.invoice.invoice_number}</span>
              <StatusBadge status={detail?.invoice.status} />
            </SheetTitle>
            <SheetDescription>{detail?.invoice.customer_name} • Balance Due: {formatCurrency(detail?.invoice.balance_due || 0)}</SheetDescription>
          </SheetHeader>
          {detail && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => handleDownloadHtml(detail)}><Download className="h-3.5 w-3.5 mr-1.5" /> HTML</Button>
                <Button size="sm" onClick={() => handlePrint(detail)}><Printer className="h-3.5 w-3.5 mr-1.5" /> Print / PDF</Button>
                {detail.invoice.status !== "DRAFT" && (
                  <>
                    <Select
                      value={detail.invoice.template_name || "MODERN"}
                      onValueChange={async (tpl) => {
                        const updated = await accountingApi.setInvoiceTemplate(detail.invoice.id, tpl);
                        setDetail({ ...detail, invoice: updated });
                        toast.success(`Template: ${tpl}`);
                      }}
                    >
                      <SelectTrigger className="w-28 h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MODERN">Modern</SelectItem>
                        <SelectItem value="CLASSIC">Classic</SelectItem>
                        <SelectItem value="THERMAL">Thermal</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button size="sm" variant="outline" onClick={async () => setUpiQr(await accountingApi.getUpiQr(detail.invoice.id))}>
                      <QrCode className="h-3.5 w-3.5 mr-1" /> UPI QR
                    </Button>
                    {!detail.invoice.irn_number && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          await accountingApi.generateEInvoice(detail.invoice.id);
                          setDetail(await invoicesApi.getDetail(detail.invoice.id));
                          toast.success("E-Invoice IRN generated");
                        }}
                      >
                        <ShieldCheck className="h-3.5 w-3.5 mr-1" /> Gen IRN
                      </Button>
                    )}
                    {!detail.invoice.eway_bill_number && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          await accountingApi.generateEWayBill(detail.invoice.id);
                          setDetail(await invoicesApi.getDetail(detail.invoice.id));
                          toast.success("E-Way Bill generated");
                        }}
                      >
                        Gen E-Way
                      </Button>
                    )}
                  </>
                )}
              </div>

              <div className="p-4 border rounded-md space-y-3 text-sm bg-muted/10">
                <div className="flex justify-between text-xs">
                  <div>
                    <div className="font-semibold text-sm">{detail.business?.company_name || "FutureKart Store"}</div>
                    <div className="text-muted-foreground">GSTIN: {detail.business?.gstin || "N/A"}</div>
                  </div>
                  <div className="text-right">
                    <div>Issue: <strong>{detail.invoice.issue_date}</strong></div>
                    <div>Due: <strong>{detail.invoice.due_date || "—"}</strong></div>
                    <div>Supply: <strong>{detail.invoice.supply_type}</strong></div>
                  </div>
                </div>
                <Table>
                  <TableHeader><TableRow><TableHead>Item</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Rate</TableHead><TableHead className="text-right">GST</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {(detail.items || []).map((i: any) => (
                      <TableRow key={i.id}>
                        <TableCell>{i.product_name}</TableCell>
                        <TableCell className="text-right tabular-nums">{i.quantity}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(i.unit_price)}</TableCell>
                        <TableCell className="text-right text-xs">{i.tax_exempt ? "Exempt" : `${i.tax_rate}%`}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">{formatCurrency(i.line_total)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="text-right space-y-1 text-xs">
                  <div>Subtotal: {formatCurrency(detail.invoice.subtotal)}</div>
                  <div>CGST: {formatCurrency(detail.invoice.cgst_amount)} | SGST: {formatCurrency(detail.invoice.sgst_amount)} | IGST: {formatCurrency(detail.invoice.igst_amount)}</div>
                  <div className="text-base font-bold pt-1">Grand Total: {formatCurrency(detail.invoice.total_amount)}</div>
                </div>
                {(detail.invoice.irn_number || detail.invoice.eway_bill_number) && (
                  <div className="border-t pt-2 text-[11px] font-mono text-muted-foreground space-y-0.5">
                    {detail.invoice.irn_number && <div>IRN: {detail.invoice.irn_number}</div>}
                    {detail.invoice.eway_bill_number && <div>E-Way Bill: {detail.invoice.eway_bill_number}</div>}
                  </div>
                )}
              </div>

              <RecordNotesPanel entityType="INVOICE" entityId={detail.invoice.id} />

              {(detail.audit_logs || []).length > 0 && (
                <div className="text-xs space-y-1 border rounded-md p-3">
                  <div className="font-semibold">Audit History</div>
                  {detail.audit_logs.map((l: any) => (
                    <div key={l.id} className="flex justify-between text-muted-foreground">
                      <span><strong>{l.action}</strong>: {l.details}</span>
                      <span>{String(l.created_at).slice(0, 19).replace("T", " ")}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* UPI QR Dialog */}
      <Dialog open={!!upiQr} onOpenChange={(o) => !o && setUpiQr(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>UPI QR • {upiQr?.invoice_number}</DialogTitle>
            <DialogDescription>Pay ₹{Number(upiQr?.amount || 0).toFixed(2)}</DialogDescription>
          </DialogHeader>
          {upiQr && <QrCodeSvg value={upiQr.upi_uri} label={`Amount Due: ₹${Number(upiQr.amount).toFixed(2)}`} />}
        </DialogContent>
      </Dialog>

      {/* Cancel Dialog */}
      <Dialog open={!!cancelTarget} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Cancel {cancelTarget?.invoice_number}?</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Cancellation reason *" required value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCancelTarget(null)}>Back</Button>
              <Button variant="destructive" onClick={async () => {
                if (!cancelReason.trim()) { toast.error("Reason is required"); return; }
                await invoicesApi.cancel(cancelTarget.id, cancelReason);
                toast.success("Invoice cancelled");
                setCancelTarget(null);
                loadAll();
              }}>Confirm Cancel</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Invoices;
