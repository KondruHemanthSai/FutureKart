import { useCallback, useEffect, useState } from "react";
import { customersApi, hasPermission, inventoryApi, quotationsApi } from "@/lib/api";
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
import { Plus, MoreHorizontal, Printer, Copy, Share2, Check, X, ArrowRightLeft, Edit } from "lucide-react";
import { toast } from "sonner";

const Quotations = () => {
  const canEdit = hasPermission("orders:create");
  const [quotes, setQuotes] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [discountAmt, setDiscountAmt] = useState("0");
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("Prices valid for 15 days. Delivery within 3 business days.");
  const [lines, setLines] = useState<Array<{ product_id: string; product_name: string; quantity: number; unit_price: number; discount_amount: number; tax_rate: number }>>([
    { product_id: "", product_name: "", quantity: 1, unit_price: 0, discount_amount: 0, tax_rate: 5 },
  ]);

  const [previewQuote, setPreviewQuote] = useState<any>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [qs, cs, ps] = await Promise.all([
        quotationsApi.list(),
        customersApi.list({ archived: false }).catch(() => []),
        inventoryApi.getProducts(),
      ]);
      setQuotes(qs);
      setCustomers(cs);
      setProducts(ps);
    } catch (err: any) {
      setError(err.message || "Failed to load quotations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setEditing(null);
    setCustomerId("");
    setCustomerName("Walk-in Customer");
    setValidUntil(new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10));
    setDiscountAmt("0");
    setNotes("");
    setLines([{ product_id: "", product_name: "", quantity: 1, unit_price: 0, discount_amount: 0, tax_rate: 5 }]);
    setDialogOpen(true);
  };

  const openEdit = (q: any) => {
    setEditing(q);
    setCustomerId(q.customer_id || "");
    setCustomerName(q.customer_name || "");
    setValidUntil(q.valid_until || "");
    setDiscountAmt(String(q.discount_amount ?? 0));
    setNotes(q.notes || "");
    setTerms(q.terms_and_conditions || "");
    setLines(
      (q.items || []).map((i: any) => ({
        product_id: i.product_id || "",
        product_name: i.product_name,
        quantity: i.quantity,
        unit_price: i.unit_price,
        discount_amount: i.discount_amount || 0,
        tax_rate: i.tax_rate ?? 5,
      }))
    );
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validLines = lines.filter((l) => l.product_name && l.quantity > 0 && l.unit_price > 0);
    if (validLines.length === 0) {
      toast.error("Add at least one valid product line");
      return;
    }
    const payload = {
      customer_id: customerId || null,
      customer_name: customerName || "Walk-in Customer",
      valid_until: validUntil || null,
      discount_amount: Number(discountAmt || 0),
      notes: notes || null,
      terms_and_conditions: terms || null,
      items: validLines,
    };
    try {
      if (editing) {
        await quotationsApi.update(editing.id, payload);
        toast.success("Quotation updated");
      } else {
        await quotationsApi.create(payload);
        toast.success("Quotation created");
      }
      setDialogOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const filtered = quotes.filter((q) => {
    if (statusFilter !== "all" && String(q.status).toUpperCase() !== statusFilter) return false;
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return String(q.quote_number || "").toLowerCase().includes(s) || String(q.customer_name || "").toLowerCase().includes(s);
  });

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <PageHeader
        title="Quotations & Estimates"
        description="Prepare customer estimates, share links, and convert approved quotes into orders or invoices."
        breadcrumbs={[{ label: "Sales" }, { label: "Quotations" }]}
        actions={
          canEdit && (
            <Button size="sm" onClick={openCreate} className="gap-1.5">
              <Plus className="h-4 w-4" /> New Quotation
            </Button>
          )
        }
      />

      <Card className="shadow-soft">
        <CardContent className="pt-5 space-y-4">
          <DataToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search quote # or customer..."
            quickFilters={
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40 h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="DRAFT">Draft</SelectItem>
                  <SelectItem value="APPROVED">Approved</SelectItem>
                  <SelectItem value="CONVERTED">Converted</SelectItem>
                  <SelectItem value="REJECTED">Rejected</SelectItem>
                </SelectContent>
              </Select>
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
                  <TableHead>Quote #</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Valid Until</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No quotations found.</TableCell></TableRow>
                ) : (
                  filtered.map((q) => (
                    <TableRow key={q.id} className="cursor-pointer" onClick={() => setPreviewQuote(q)}>
                      <TableCell className="font-mono text-xs font-medium">{q.quote_number}</TableCell>
                      <TableCell className="font-medium">{q.customer_name}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{q.valid_until || "Open"}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(q.total_amount)}</TableCell>
                      <TableCell><StatusBadge status={q.status} /></TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setPreviewQuote(q)}><Printer className="h-3.5 w-3.5" /> Preview / Print</DropdownMenuItem>
                            {canEdit && q.status !== "CONVERTED" && (
                              <>
                                <DropdownMenuItem onClick={() => openEdit(q)}><Edit className="h-3.5 w-3.5" /> Edit Quote</DropdownMenuItem>
                                <DropdownMenuItem onClick={async () => { await quotationsApi.updateStatus(q.id, "APPROVED"); toast.success("Approved"); loadAll(); }}>
                                  <Check className="h-3.5 w-3.5 text-emerald-600" /> Mark Approved
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={async () => { await quotationsApi.updateStatus(q.id, "REJECTED"); toast.success("Rejected"); loadAll(); }}>
                                  <X className="h-3.5 w-3.5 text-rose-600" /> Mark Rejected
                                </DropdownMenuItem>
                              </>
                            )}
                            {canEdit && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={async () => { await quotationsApi.duplicate(q.id); toast.success("Duplicated"); loadAll(); }}>
                                  <Copy className="h-3.5 w-3.5" /> Duplicate
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={async () => {
                                  const res = await quotationsApi.share(q.id);
                                  navigator.clipboard?.writeText(res.share_path);
                                  toast.success(`Link copied: ${res.share_path}`);
                                }}>
                                  <Share2 className="h-3.5 w-3.5" /> Copy Share Link
                                </DropdownMenuItem>
                                {q.status !== "REJECTED" && q.status !== "CONVERTED" && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={async () => { await quotationsApi.convertToOrder(q.id); toast.success("Converted to Sales Order"); loadAll(); }}>
                                      <ArrowRightLeft className="h-3.5 w-3.5" /> Convert to Order
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={async () => { await quotationsApi.convertToInvoice(q.id, false); toast.success("Converted to Draft Invoice"); loadAll(); }}>
                                      <ArrowRightLeft className="h-3.5 w-3.5" /> Convert to Invoice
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

      {/* Create / Edit Quotation Modal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.quote_number}` : "New Quotation"}</DialogTitle>
            <DialogDescription>Select customer, add line items, and optionally adjust discounts or terms.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <FormSection title="Customer & Validity">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Customer</Label>
                  <Select
                    value={customerId || "walkin"}
                    onValueChange={(v) => {
                      if (v === "walkin") { setCustomerId(""); setCustomerName("Walk-in Customer"); }
                      else {
                        const c = customers.find((x) => x.id === v);
                        setCustomerId(v);
                        setCustomerName(c?.name || "Customer");
                      }
                    }}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="walkin">Walk-in / Custom</SelectItem>
                      {customers.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Display Name *</Label>
                  <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Valid Until</Label>
                  <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
                </div>
              </div>
            </FormSection>

            <FormSection title="Line Items">
              <div className="space-y-2">
                {lines.map((l, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-5">
                      <Select
                        value={l.product_id}
                        onValueChange={(pid) => {
                          const prod = products.find((p) => p.id === pid);
                          if (!prod) return;
                          setLines(lines.map((x, i) => i === idx ? { ...x, product_id: pid, product_name: prod.name, unit_price: Number(prod.selling_price), tax_rate: Number(prod.tax_rate ?? 5) } : x));
                        }}
                      >
                        <SelectTrigger><SelectValue placeholder="Choose product" /></SelectTrigger>
                        <SelectContent>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} (₹{p.selling_price})</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <Input className="col-span-2" type="number" min="1" value={l.quantity} onChange={(e) => setLines(lines.map((x, i) => i === idx ? { ...x, quantity: Number(e.target.value) } : x))} />
                    <Input className="col-span-2" type="number" step="0.01" min="0.01" value={l.unit_price} onChange={(e) => setLines(lines.map((x, i) => i === idx ? { ...x, unit_price: Number(e.target.value) } : x))} />
                    <Input className="col-span-2" type="number" step="0.01" min="0" placeholder="Disc ₹" value={l.discount_amount} onChange={(e) => setLines(lines.map((x, i) => i === idx ? { ...x, discount_amount: Number(e.target.value) } : x))} />
                    <Input className="col-span-1" type="number" step="0.1" value={l.tax_rate} onChange={(e) => setLines(lines.map((x, i) => i === idx ? { ...x, tax_rate: Number(e.target.value) } : x))} />
                  </div>
                ))}
                <Button type="button" size="sm" variant="outline" onClick={() => setLines([...lines, { product_id: "", product_name: "", quantity: 1, unit_price: 0, discount_amount: 0, tax_rate: 5 }])}>
                  + Add Line
                </Button>
              </div>
            </FormSection>

            <FormSection title="Discounts & Terms" collapsible defaultOpen={false}>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Overall Discount (₹)</Label>
                  <Input type="number" step="0.01" min="0" value={discountAmt} onChange={(e) => setDiscountAmt(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Internal Notes</Label>
                  <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Terms &amp; Conditions</Label>
                <Input value={terms} onChange={(e) => setTerms(e.target.value)} />
              </div>
            </FormSection>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Save Quotation</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Preview Side Drawer */}
      <Sheet open={!!previewQuote} onOpenChange={(o) => !o && setPreviewQuote(null)}>
        <SheetContent className="sm:max-w-xl">
          <SheetHeader>
            <SheetTitle className="flex items-center justify-between pr-6">
              <span>{previewQuote?.quote_number}</span>
              <StatusBadge status={previewQuote?.status} />
            </SheetTitle>
            <SheetDescription>Prepared for {previewQuote?.customer_name}</SheetDescription>
          </SheetHeader>
          {previewQuote && (
            <div className="space-y-4">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Valid Until: {previewQuote.valid_until || "Open"}</span>
                <Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="h-3.5 w-3.5 mr-1.5" /> Print / PDF</Button>
              </div>
              <Table>
                <TableHeader><TableRow><TableHead>Item</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Rate</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
                <TableBody>
                  {(previewQuote.items || []).map((i: any) => (
                    <TableRow key={i.id}>
                      <TableCell>{i.product_name}</TableCell>
                      <TableCell className="text-right tabular-nums">{i.quantity}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(i.unit_price)}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatCurrency(i.line_total)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="border-t pt-3 text-right space-y-1 text-xs">
                <div>Subtotal: {formatCurrency(previewQuote.subtotal)}</div>
                <div>GST Tax: {formatCurrency(previewQuote.tax_amount)}</div>
                <div className="text-base font-bold pt-1">Total: {formatCurrency(previewQuote.total_amount)}</div>
              </div>
              {previewQuote.terms_and_conditions && <p className="text-xs text-muted-foreground border-t pt-2">{previewQuote.terms_and_conditions}</p>}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default Quotations;
