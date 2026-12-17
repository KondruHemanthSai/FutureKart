import { useCallback, useEffect, useMemo, useState } from "react";
import { hasPermission, suppliersApi } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ErrorState, TableSkeleton } from "@/components/PageState";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Truck, Plus, Search, Edit, Archive, RotateCcw, FileText } from "lucide-react";
import { toast } from "sonner";

const EMPTY_SUPPLIER = {
  name: "",
  contact_person: "",
  email: "",
  phone: "",
  gstin: "",
  pan: "",
  payment_terms: "Net 30",
  address: "",
  opening_balance: "0",
  notes: "",
};

const Suppliers = () => {
  const canEdit = hasPermission("suppliers:edit");
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState(EMPTY_SUPPLIER);
  const [saving, setSaving] = useState(false);

  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerData, setLedgerData] = useState<any>(null);
  const [txForm, setTxForm] = useState({ tx_type: "PURCHASE", amount: "", reference_no: "", payment_mode: "Bank Transfer", notes: "" });

  const [archiveTarget, setArchiveTarget] = useState<any>(null);

  const fetchSuppliers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await suppliersApi.list({ search: search || undefined, archived: showArchived });
      setSuppliers(data);
    } catch (err: any) {
      setError(err.message || "Failed to load suppliers");
    } finally {
      setLoading(false);
    }
  }, [search, showArchived]);

  useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_SUPPLIER);
    setDialogOpen(true);
  };

  const openEdit = (s: any) => {
    setEditing(s);
    setForm({
      name: s.name || "",
      contact_person: s.contact_person || "",
      email: s.email || "",
      phone: s.phone || "",
      gstin: s.gstin || "",
      pan: s.pan || "",
      payment_terms: s.payment_terms || "Net 30",
      address: s.address || "",
      opening_balance: String(s.opening_balance ?? 0),
      notes: s.notes || "",
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form, opening_balance: Number(form.opening_balance || 0) };
      if (editing) {
        await suppliersApi.update(editing.id, payload);
        toast.success("Supplier updated");
      } else {
        await suppliersApi.create(payload);
        toast.success("Supplier added");
      }
      setDialogOpen(false);
      fetchSuppliers();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openLedger = async (id: string) => {
    try {
      const res = await suppliersApi.getLedger(id);
      setLedgerData(res);
      setLedgerOpen(true);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ledgerData) return;
    try {
      await suppliersApi.addTransaction(ledgerData.supplier.id, {
        tx_type: txForm.tx_type,
        amount: Number(txForm.amount),
        reference_no: txForm.reference_no || undefined,
        payment_mode: txForm.payment_mode || undefined,
        notes: txForm.notes || undefined,
      });
      toast.success("Supplier entry recorded");
      setTxForm({ tx_type: "PURCHASE", amount: "", reference_no: "", payment_mode: "Bank Transfer", notes: "" });
      const refreshed = await suppliersApi.getLedger(ledgerData.supplier.id);
      setLedgerData(refreshed);
      fetchSuppliers();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleArchiveConfirm = async () => {
    if (!archiveTarget) return;
    try {
      await suppliersApi.archive(archiveTarget.id, !archiveTarget.is_archived);
      toast.success(archiveTarget.is_archived ? "Supplier restored" : "Supplier archived");
      setArchiveTarget(null);
      fetchSuppliers();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const totalPayables = useMemo(
    () => suppliers.reduce((sum, s) => sum + Number(s.outstanding_balance || 0), 0),
    [suppliers]
  );

  const renderTxTable = (rows: any[]) => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Reference</TableHead>
          <TableHead className="text-right">Credit / Billed (+)</TableHead>
          <TableHead className="text-right">Debit / Paid (-)</TableHead>
          <TableHead className="text-right">Running Payable</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 ? (
          <TableRow>
            <TableCell colSpan={6} className="text-center text-muted-foreground py-6">
              No records available.
            </TableCell>
          </TableRow>
        ) : (
          rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="text-xs">{String(r.tx_date).slice(0, 10)}</TableCell>
              <TableCell><Badge variant="outline">{r.tx_type}</Badge></TableCell>
              <TableCell className="text-xs">{r.reference_no || r.notes || "—"}</TableCell>
              <TableCell className="text-right">{r.credit_amount > 0 ? `₹${r.credit_amount.toFixed(2)}` : "—"}</TableCell>
              <TableCell className="text-right text-emerald-600">{r.debit_amount > 0 ? `₹${r.debit_amount.toFixed(2)}` : "—"}</TableCell>
              <TableCell className="text-right font-semibold">₹{Number(r.running_balance).toFixed(2)}</TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );

  return (
    <div className="p-6 md:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Suppliers</h1>
          <p className="text-muted-foreground">Manage vendor tax profiles, purchase history, payments, and ledgers</p>
        </div>
        {canEdit && (
          <Button onClick={openAdd} className="gap-2">
            <Plus className="h-4 w-4" /> Add Supplier
          </Button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {showArchived ? "Archived" : "Active"} Suppliers
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{suppliers.length}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Outstanding Payables</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-primary">
            ₹{totalPayables.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search vendor name, contact person, phone, email, or GSTIN..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Button variant={showArchived ? "secondary" : "outline"} onClick={() => setShowArchived(!showArchived)}>
              {showArchived ? "Viewing Archived" : "Show Archived"}
            </Button>
          </div>

          {error ? (
            <ErrorState message={error} onRetry={fetchSuppliers} />
          ) : loading ? (
            <TableSkeleton rows={5} />
          ) : suppliers.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground space-y-2">
              <Truck className="h-10 w-10 mx-auto opacity-50" />
              <p className="font-medium">No {showArchived ? "archived" : "active"} suppliers found</p>
              {canEdit && !showArchived && (
                <Button variant="outline" size="sm" onClick={openAdd}>
                  Add your first supplier
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>GSTIN & Terms</TableHead>
                    <TableHead className="text-right">Outstanding Payable</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suppliers.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>
                        <div className="font-medium">{s.name}</div>
                        <div className="text-xs text-muted-foreground">{s.contact_person || "—"}</div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{s.phone || "—"}</div>
                        <div className="text-xs text-muted-foreground">{s.email || "—"}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{s.payment_terms || "Net 30"}</Badge>
                        {s.gstin && <div className="text-xs text-muted-foreground mt-1">GSTIN: {s.gstin}</div>}
                      </TableCell>
                      <TableCell className="text-right font-semibold">
                        ₹{Number(s.outstanding_balance || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button size="sm" variant="ghost" onClick={() => openLedger(s.id)} title="View Ledger & History">
                          <FileText className="h-4 w-4" />
                        </Button>
                        {canEdit && (
                          <>
                            <Button size="sm" variant="ghost" onClick={() => openEdit(s)} title="Edit Supplier">
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setArchiveTarget(s)}
                              title={s.is_archived ? "Restore" : "Archive"}
                            >
                              {s.is_archived ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                            </Button>
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Supplier Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Supplier" : "Add Supplier"}</DialogTitle>
            <DialogDescription>Manage vendor contact details, tax IDs, and payment terms.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Supplier Name *</Label>
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Contact Person</Label>
                <Input value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>GSTIN</Label>
                <Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />
              </div>
              <div className="space-y-1.5">
                <Label>PAN</Label>
                <Input value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} />
              </div>
              <div className="space-y-1.5">
                <Label>Payment Terms</Label>
                <Select value={form.payment_terms} onValueChange={(v) => setForm({ ...form, payment_terms: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Immediate">Immediate</SelectItem>
                    <SelectItem value="Net 15">Net 15</SelectItem>
                    <SelectItem value="Net 30">Net 30</SelectItem>
                    <SelectItem value="Net 45">Net 45</SelectItem>
                    <SelectItem value="Net 60">Net 60</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {!editing && (
                <div className="space-y-1.5">
                  <Label>Opening Balance Payable (₹)</Label>
                  <Input type="number" min="0" step="0.01" value={form.opening_balance} onChange={(e) => setForm({ ...form, opening_balance: e.target.value })} />
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Address</Label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Supplier"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Supplier Ledger & History */}
      <Dialog open={ledgerOpen} onOpenChange={setLedgerOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{ledgerData?.supplier.name} — Supplier Ledger</DialogTitle>
            <DialogDescription>Purchase bills, vendor payments, returns, and running balance payable.</DialogDescription>
          </DialogHeader>
          {ledgerData && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-xs text-muted-foreground">Total Purchased</p>
                  <p className="text-lg font-bold">₹{Number(ledgerData.summary.total_purchased).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-xs text-muted-foreground">Total Paid</p>
                  <p className="text-lg font-bold text-emerald-600">₹{Number(ledgerData.summary.total_paid).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-xs text-muted-foreground">Closing Payable</p>
                  <p className="text-lg font-bold text-primary">₹{Number(ledgerData.summary.closing_balance).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
                </div>
              </div>

              {canEdit && (
                <form onSubmit={handleAddTx} className="grid grid-cols-2 md:grid-cols-5 gap-2 p-3 border rounded-lg">
                  <Select value={txForm.tx_type} onValueChange={(v) => setTxForm({ ...txForm, tx_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PURCHASE">Purchase (+)</SelectItem>
                      <SelectItem value="PAYMENT">Payment (-)</SelectItem>
                      <SelectItem value="RETURN">Return (-)</SelectItem>
                      <SelectItem value="ADJUSTMENT">Adjustment (+)</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input type="number" step="0.01" min="0.01" placeholder="Amount ₹" required value={txForm.amount} onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })} />
                  <Input placeholder="Bill / Ref #" value={txForm.reference_no} onChange={(e) => setTxForm({ ...txForm, reference_no: e.target.value })} />
                  <Input placeholder="Mode (NEFT/UPI/Cash)" value={txForm.payment_mode} onChange={(e) => setTxForm({ ...txForm, payment_mode: e.target.value })} />
                  <Button type="submit">Record</Button>
                </form>
              )}

              <Tabs defaultValue="ledger">
                <TabsList>
                  <TabsTrigger value="ledger">Full Ledger ({ledgerData.ledger.length})</TabsTrigger>
                  <TabsTrigger value="purchases">Purchases ({ledgerData.purchases.length})</TabsTrigger>
                  <TabsTrigger value="payments">Payments ({ledgerData.payments.length})</TabsTrigger>
                </TabsList>
                <TabsContent value="ledger">{renderTxTable(ledgerData.ledger)}</TabsContent>
                <TabsContent value="purchases">{renderTxTable(ledgerData.purchases)}</TabsContent>
                <TabsContent value="payments">{renderTxTable(ledgerData.payments)}</TabsContent>
              </Tabs>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!archiveTarget}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={archiveTarget?.is_archived ? "Restore Supplier?" : "Archive Supplier?"}
        description={`Are you sure you want to ${archiveTarget?.is_archived ? "restore" : "archive"} ${archiveTarget?.name}?`}
        confirmLabel={archiveTarget?.is_archived ? "Restore" : "Archive"}
        onConfirm={handleArchiveConfirm}
      />
    </div>
  );
};

export default Suppliers;
