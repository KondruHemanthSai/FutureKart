import { useCallback, useEffect, useMemo, useState } from "react";
import { customersApi, getStoredSession, hasPermission, teamApi } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ErrorState, TableSkeleton } from "@/components/PageState";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PageHeader } from "@/components/saas/PageHeader";
import { DataToolbar } from "@/components/saas/DataToolbar";
import { StatusBadge } from "@/components/saas/StatusBadge";
import { FormSection } from "@/components/saas/FormSection";
import { RecordNotesPanel } from "@/components/RecordNotesPanel";
import { Plus, Edit, Archive, RotateCcw, FileText, AlertTriangle, MoreHorizontal, UserPlus } from "lucide-react";
import { toast } from "sonner";

const EMPTY_FORM = {
  name: "",
  customer_type: "individual",
  company_name: "",
  email: "",
  phone: "",
  alternate_phone: "",
  gstin: "",
  pan: "",
  tax_treatment: "unregistered",
  state_code: "",
  billing_address: "",
  shipping_address: "",
  credit_limit: "0",
  opening_balance: "0",
  notes: "",
};

const Customers = () => {
  const canEdit = hasPermission("customers:edit");
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [sameAsBilling, setSameAsBilling] = useState(true);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailData, setDetailData] = useState<{ customer: any; transactions: any[]; credit_available: number } | null>(null);
  const [txForm, setTxForm] = useState({ tx_type: "PAYMENT", amount: "", reference_no: "", payment_mode: "UPI", notes: "" });
  const [archiveTarget, setArchiveTarget] = useState<any>(null);
  const [invitationLink, setInvitationLink] = useState("");

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await customersApi.list({ search: search || undefined, type: typeFilter, archived: showArchived });
      setCustomers(data);
    } catch (err: any) {
      setError(err.message || "Failed to load customers");
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, showArchived]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const checkDuplicateNow = async () => {
    if (!form.email && !form.phone && !form.gstin) { setDuplicateWarning(null); return; }
    try {
      const res = await customersApi.checkDuplicate({
        email: form.email || undefined,
        phone: form.phone || undefined,
        gstin: form.gstin || undefined,
        excludeId: editing?.id,
      });
      if (res.duplicate && res.matches.length > 0) {
        setDuplicateWarning(`Matching customer exists: ${res.matches[0].name} (${res.matches[0].phone || res.matches[0].email})`);
      } else setDuplicateWarning(null);
    } catch { setDuplicateWarning(null); }
  };

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setSameAsBilling(true);
    setDuplicateWarning(null);
    setDrawerOpen(true);
  };

  const openEdit = (c: any) => {
    setEditing(c);
    setForm({
      name: c.name || "",
      customer_type: c.customer_type || "individual",
      company_name: c.company_name || "",
      email: c.email || "",
      phone: c.phone || "",
      alternate_phone: c.alternate_phone || "",
      gstin: c.gstin || "",
      pan: c.pan || "",
      tax_treatment: c.tax_treatment || "unregistered",
      state_code: c.state_code || "",
      billing_address: c.billing_address || "",
      shipping_address: c.shipping_address || "",
      credit_limit: String(c.credit_limit ?? 0),
      opening_balance: String(c.opening_balance ?? 0),
      notes: c.notes || "",
    });
    setSameAsBilling(!c.shipping_address || c.shipping_address === c.billing_address);
    setDuplicateWarning(null);
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        shipping_address: sameAsBilling ? form.billing_address : form.shipping_address,
        credit_limit: Number(form.credit_limit || 0),
        opening_balance: Number(form.opening_balance || 0),
      };
      if (editing) {
        await customersApi.update(editing.id, payload);
        toast.success("Customer updated");
      } else {
        await customersApi.create(payload);
        toast.success("Customer added");
      }
      setDrawerOpen(false);
      fetchCustomers();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (id: string) => {
    try {
      const res = await customersApi.getOne(id);
      setDetailData(res);
      setDetailOpen(true);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailData) return;
    try {
      await customersApi.addTransaction(detailData.customer.id, {
        tx_type: txForm.tx_type,
        amount: Number(txForm.amount),
        reference_no: txForm.reference_no || undefined,
        payment_mode: txForm.payment_mode || undefined,
        notes: txForm.notes || undefined,
      });
      toast.success("Transaction recorded");
      setTxForm({ tx_type: "PAYMENT", amount: "", reference_no: "", payment_mode: "UPI", notes: "" });
      setDetailData(await customersApi.getOne(detailData.customer.id));
      fetchCustomers();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const totalOutstanding = useMemo(
    () => customers.reduce((s, c) => s + Number(c.outstanding_balance || 0), 0),
    [customers]
  );

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <PageHeader
        title="Customers"
        description={`Directory of ${customers.length} account(s) • Total receivables: ₹${totalOutstanding.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`}
        breadcrumbs={[{ label: "Sales" }, { label: "Customers" }]}
        actions={
          canEdit && (
            <Button size="sm" onClick={openAdd} className="gap-1.5">
              <Plus className="h-4 w-4" /> Add Customer
            </Button>
          )
        }
      />

      <Card className="shadow-soft">
        <CardContent className="pt-5 space-y-4">
          <DataToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search name, company, phone, GSTIN..."
            quickFilters={
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-36 h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="individual">Individual</SelectItem>
                  <SelectItem value="business">Business</SelectItem>
                </SelectContent>
              </Select>
            }
            advancedFilters={
              <div className="space-y-3">
                <label className="flex items-center justify-between text-xs border p-3 rounded-md cursor-pointer">
                  <span>Show archived customers</span>
                  <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
                </label>
              </div>
            }
          />

          {error ? (
            <ErrorState message={error} onRetry={fetchCustomers} />
          ) : loading ? (
            <TableSkeleton rows={5} />
          ) : customers.length === 0 ? (
            <div className="text-center py-10 text-xs text-muted-foreground">No customers found.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead className="text-right">Credit Limit</TableHead>
                  <TableHead className="text-right">Outstanding</TableHead>
                  <TableHead className="w-12 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.map((c) => {
                  const overLimit = Number(c.credit_limit || 0) > 0 && Number(c.outstanding_balance || 0) > Number(c.credit_limit);
                  return (
                    <TableRow key={c.id} className="cursor-pointer" onClick={() => openDetail(c.id)}>
                      <TableCell>
                        <div className="font-medium">{c.name}</div>
                        {c.company_name && <div className="text-xs text-muted-foreground">{c.company_name}</div>}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize text-[11px]">{c.customer_type}</Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <div className="text-foreground">{c.phone || "—"}</div>
                        <div>{c.email || "—"}</div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        ₹{Number(c.credit_limit || 0).toLocaleString("en-IN")}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <span className={overLimit ? "font-semibold text-destructive" : "font-medium"}>
                          ₹{Number(c.outstanding_balance || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                        </span>
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openDetail(c.id)}><FileText className="h-3.5 w-3.5" /> View Details &amp; Ledger</DropdownMenuItem>
                            {canEdit && <DropdownMenuItem onClick={() => openEdit(c)}><Edit className="h-3.5 w-3.5" /> Edit Customer</DropdownMenuItem>}
                            {getStoredSession()?.user.role === "ADMIN" && c.email && !c.is_archived && (
                              <DropdownMenuItem onClick={async () => {
                                try {
                                  const inv = await teamApi.inviteCustomer(c.id);
                                  setInvitationLink(new URL(`/auth#customer-invite=${encodeURIComponent(inv.invitation_token)}`, window.location.origin).href);
                                } catch (err: any) { toast.error(err.message || "Could not invite"); }
                              }}>
                                <UserPlus className="h-3.5 w-3.5" /> Invite to Portal
                              </DropdownMenuItem>
                            )}
                            {canEdit && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => setArchiveTarget(c)}>
                                  {c.is_archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                                  {c.is_archived ? "Restore" : "Archive"}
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
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Side Drawer */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{editing ? "Edit Customer" : "Add Customer"}</SheetTitle>
            <SheetDescription>Required fields are marked *. Tax, credit and address sections expand below.</SheetDescription>
          </SheetHeader>
          {duplicateWarning && (
            <div className="mb-3 flex items-center gap-2 p-2.5 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{duplicateWarning}</span>
            </div>
          )}
          <form onSubmit={handleSave} className="space-y-4">
            <FormSection title="Basic Contact">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Type</Label>
                  <Select value={form.customer_type} onValueChange={(v) => setForm({ ...form, customer_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="individual">Individual</SelectItem>
                      <SelectItem value="business">Business</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Display Name *</Label>
                  <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Phone</Label>
                  <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} onBlur={checkDuplicateNow} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Email</Label>
                  <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} onBlur={checkDuplicateNow} />
                </div>
              </div>
              {form.customer_type === "business" && (
                <div className="space-y-1">
                  <Label className="text-xs">Company Name</Label>
                  <Input value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} />
                </div>
              )}
            </FormSection>

            <FormSection title="Tax, Credit Limit & Opening Balance" collapsible defaultOpen={false}>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label className="text-xs">GSTIN</Label><Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} onBlur={checkDuplicateNow} /></div>
                <div className="space-y-1"><Label className="text-xs">PAN</Label><Input value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} /></div>
                <div className="space-y-1">
                  <Label className="text-xs">Tax Treatment</Label>
                  <Select value={form.tax_treatment} onValueChange={(v) => setForm({ ...form, tax_treatment: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="registered">Registered</SelectItem>
                      <SelectItem value="composition">Composition</SelectItem>
                      <SelectItem value="unregistered">Unregistered</SelectItem>
                      <SelectItem value="exempt">Exempt / SEZ</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1"><Label className="text-xs">State Code</Label><Input value={form.state_code} onChange={(e) => setForm({ ...form, state_code: e.target.value })} /></div>
                <div className="space-y-1"><Label className="text-xs">Credit Limit (₹)</Label><Input type="number" min="0" value={form.credit_limit} onChange={(e) => setForm({ ...form, credit_limit: e.target.value })} /></div>
                {!editing && (
                  <div className="space-y-1"><Label className="text-xs">Opening Balance (₹)</Label><Input type="number" min="0" value={form.opening_balance} onChange={(e) => setForm({ ...form, opening_balance: e.target.value })} /></div>
                )}
              </div>
            </FormSection>

            <FormSection title="Addresses & Notes" collapsible defaultOpen={false}>
              <div className="space-y-1"><Label className="text-xs">Billing Address</Label><Input value={form.billing_address} onChange={(e) => setForm({ ...form, billing_address: e.target.value })} /></div>
              <label className="text-xs flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={sameAsBilling} onChange={(e) => setSameAsBilling(e.target.checked)} />
                Shipping address matches billing
              </label>
              {!sameAsBilling && <Input placeholder="Shipping Address" value={form.shipping_address} onChange={(e) => setForm({ ...form, shipping_address: e.target.value })} />}
              <Input placeholder="Internal Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </FormSection>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Customer"}</Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Customer Detail Drawer (Tabbed: Overview | Ledger | Notes) */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent className="sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>{detailData?.customer.name}</SheetTitle>
            <SheetDescription>
              {detailData?.customer.company_name || detailData?.customer.customer_type} • Outstanding: ₹{Number(detailData?.customer.outstanding_balance || 0).toFixed(2)}
            </SheetDescription>
          </SheetHeader>
          {detailData && (
            <Tabs defaultValue="ledger" className="space-y-4">
              <TabsList>
                <TabsTrigger value="overview">Profile &amp; Credit</TabsTrigger>
                <TabsTrigger value="ledger">Ledger ({detailData.transactions.length})</TabsTrigger>
                <TabsTrigger value="notes">Notes &amp; Files</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <div className="p-3 rounded-md border"><div className="text-muted-foreground">Outstanding</div><div className="text-base font-semibold tabular-nums">₹{Number(detailData.customer.outstanding_balance || 0).toFixed(2)}</div></div>
                  <div className="p-3 rounded-md border"><div className="text-muted-foreground">Credit Limit</div><div className="text-base font-semibold tabular-nums">₹{Number(detailData.customer.credit_limit || 0).toFixed(2)}</div></div>
                  <div className="p-3 rounded-md border"><div className="text-muted-foreground">Available Credit</div><div className="text-base font-semibold text-primary tabular-nums">₹{Number(detailData.credit_available || 0).toFixed(2)}</div></div>
                </div>
                <div className="p-3 rounded-md border space-y-1">
                  <div><strong>Phone:</strong> {detailData.customer.phone || "—"}</div>
                  <div><strong>Email:</strong> {detailData.customer.email || "—"}</div>
                  <div><strong>GSTIN:</strong> {detailData.customer.gstin || "—"}</div>
                  <div><strong>Billing Address:</strong> {detailData.customer.billing_address || "—"}</div>
                </div>
              </TabsContent>

              <TabsContent value="ledger" className="space-y-3">
                {canEdit && (
                  <form onSubmit={handleAddTx} className="grid grid-cols-2 md:grid-cols-5 gap-2 p-2.5 border rounded-md bg-muted/20">
                    <Select value={txForm.tx_type} onValueChange={(v) => setTxForm({ ...txForm, tx_type: v })}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PAYMENT">Payment (-)</SelectItem>
                        <SelectItem value="INVOICE">Charge (+)</SelectItem>
                        <SelectItem value="REFUND">Refund (-)</SelectItem>
                        <SelectItem value="ADJUSTMENT">Adjustment (+)</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input className="h-8 text-xs" type="number" step="0.01" min="0.01" placeholder="Amount ₹" required value={txForm.amount} onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })} />
                    <Input className="h-8 text-xs" placeholder="Ref #" value={txForm.reference_no} onChange={(e) => setTxForm({ ...txForm, reference_no: e.target.value })} />
                    <Input className="h-8 text-xs" placeholder="Mode" value={txForm.payment_mode} onChange={(e) => setTxForm({ ...txForm, payment_mode: e.target.value })} />
                    <Button type="submit" size="sm" className="h-8 text-xs">Record</Button>
                  </form>
                )}
                <Table>
                  <TableHeader>
                    <TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Ref</TableHead><TableHead className="text-right">Debit</TableHead><TableHead className="text-right">Credit</TableHead><TableHead className="text-right">Balance</TableHead></TableRow>
                  </TableHeader>
                  <TableBody>
                    {detailData.transactions.length === 0 ? (
                      <TableRow><TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-6">No transactions recorded yet.</TableCell></TableRow>
                    ) : (
                      detailData.transactions.map((t) => (
                        <TableRow key={t.id}>
                          <TableCell className="text-xs text-muted-foreground">{String(t.tx_date).slice(0, 10)}</TableCell>
                          <TableCell><StatusBadge status={t.tx_type} /></TableCell>
                          <TableCell className="text-xs">{t.reference_no || t.notes || "—"}</TableCell>
                          <TableCell className="text-right text-xs tabular-nums">{t.debit_amount > 0 ? `₹${t.debit_amount.toFixed(2)}` : "—"}</TableCell>
                          <TableCell className="text-right text-xs text-emerald-600 tabular-nums">{t.credit_amount > 0 ? `₹${t.credit_amount.toFixed(2)}` : "—"}</TableCell>
                          <TableCell className="text-right text-xs font-semibold tabular-nums">₹{Number(t.running_balance).toFixed(2)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TabsContent>

              <TabsContent value="notes">
                <RecordNotesPanel entityType="CUSTOMER" entityId={detailData.customer.id} />
              </TabsContent>
            </Tabs>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={!!invitationLink} onOpenChange={(o) => !o && setInvitationLink("")}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Customer Portal Invitation</DialogTitle>
            <DialogDescription>Share this link with the customer (valid 24 hours).</DialogDescription>
          </DialogHeader>
          <Input readOnly value={invitationLink} onFocus={(e) => e.target.select()} />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!archiveTarget}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={archiveTarget?.is_archived ? "Restore Customer?" : "Archive Customer?"}
        description={`Are you sure you want to ${archiveTarget?.is_archived ? "restore" : "archive"} ${archiveTarget?.name}?`}
        confirmLabel={archiveTarget?.is_archived ? "Restore" : "Archive"}
        onConfirm={async () => {
          if (!archiveTarget) return;
          await customersApi.archive(archiveTarget.id, !archiveTarget.is_archived);
          toast.success(archiveTarget.is_archived ? "Customer restored" : "Customer archived");
          setArchiveTarget(null);
          fetchCustomers();
        }}
      />
    </div>
  );
};

export default Customers;
