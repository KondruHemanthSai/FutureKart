import { useCallback, useEffect, useState } from "react";
import { getStoredSession, portalApi, productivityApi } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RecordNotesPanel } from "@/components/RecordNotesPanel";
import { Activity, Sliders, Bookmark, Trash2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

const Productivity = () => {
  const canManagePortalDesk = getStoredSession()?.user.role === "ADMIN";
  const [activity, setActivity] = useState<any[]>([]);
  const [customFields, setCustomFields] = useState<any[]>([]);
  const [savedFilters, setSavedFilters] = useState<any[]>([]);
  const [docSequences, setDocSequences] = useState<any[]>([]);
  const [portalReturns, setPortalReturns] = useState<any[]>([]);
  const [portalTickets, setPortalTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [cfForm, setCfForm] = useState({ entity_type: "PRODUCT", field_label: "", field_type: "TEXT" });
  const [sfForm, setSfForm] = useState({ module_name: "inventory", filter_name: "", filter_json: "{\"stockFilter\":\"low_stock\"}" });
  const [seqForm, setSeqForm] = useState({ doc_type: "SALES", prefix: "FK", separator_char: "-", next_number: 1001, pad_digits: 4 });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [act, cfs, sfs, seqs, rets, tkts] = await Promise.all([
        productivityApi.getActivityTimeline(),
        productivityApi.listCustomFields(),
        productivityApi.listSavedFilters(),
        productivityApi.listDocSequences().catch(() => []),
        canManagePortalDesk ? portalApi.listReturns() : Promise.resolve([]),
        canManagePortalDesk ? portalApi.listTickets() : Promise.resolve([]),
      ]);
      setActivity(act);
      setCustomFields(cfs);
      setSavedFilters(sfs);
      setDocSequences(seqs);
      setPortalReturns(rets);
      setPortalTickets(tkts);
    } catch (err: any) {
      toast.error(err.message || "Failed to load productivity hub");
    } finally {
      setLoading(false);
    }
  }, [canManagePortalDesk]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateCustomField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfForm.field_label.trim()) return;
    try {
      await productivityApi.createCustomField(cfForm);
      setCfForm((p) => ({ ...p, field_label: "" }));
      toast.success("Custom field added");
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleSaveFilter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sfForm.filter_name.trim()) return;
    try {
      await productivityApi.saveFilter(sfForm);
      setSfForm((p) => ({ ...p, filter_name: "" }));
      toast.success("Saved filter preset created");
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="h-7 w-7 text-primary" />
            Activity, Custom Fields &amp; Workspace Notes
          </h1>
          <p className="text-muted-foreground text-sm">
            Unified audit timeline, custom schema fields, saved filters, and internal attachments.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadAll} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      <Tabs defaultValue="activity" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="activity">Activity Timeline</TabsTrigger>
          <TabsTrigger value="custom_fields">Custom Fields</TabsTrigger>
          <TabsTrigger value="saved_filters">Saved Filters</TabsTrigger>
          <TabsTrigger value="doc_sequences">Custom Document Numbering</TabsTrigger>
          {canManagePortalDesk && <TabsTrigger value="portal_desk">Portal Returns &amp; Tickets ({portalReturns.length + portalTickets.length})</TabsTrigger>}
          <TabsTrigger value="notes">Workspace Notes</TabsTrigger>
        </TabsList>

        <TabsContent value="activity">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Audit &amp; Operational Timeline</CardTitle>
              <CardDescription>Combined feed across inventory movements, billing audits, and team notes.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Module</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Summary</TableHead>
                    <TableHead>Actor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activity.map((row, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="text-xs text-muted-foreground">{String(row.created_at || "").slice(0, 19).replace("T", " ")}</TableCell>
                      <TableCell><Badge variant="outline">{row.module_name}</Badge></TableCell>
                      <TableCell className="font-mono text-xs">{row.action}</TableCell>
                      <TableCell>{row.summary}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{row.actor_email}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="custom_fields" className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Sliders className="h-4 w-4" /> Define Custom Field</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleCreateCustomField} className="flex flex-wrap items-end gap-3">
                <div>
                  <Label>Module / Entity</Label>
                  <Select value={cfForm.entity_type} onValueChange={(v) => setCfForm((p) => ({ ...p, entity_type: v }))}>
                    <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PRODUCT">Product</SelectItem>
                      <SelectItem value="CUSTOMER">Customer</SelectItem>
                      <SelectItem value="INVOICE">Invoice</SelectItem>
                      <SelectItem value="ORDER">Order</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-[220px]">
                  <Label>Field Label</Label>
                  <Input value={cfForm.field_label} onChange={(e) => setCfForm((p) => ({ ...p, field_label: e.target.value }))} placeholder="Warranty Months" />
                </div>
                <div>
                  <Label>Type</Label>
                  <Select value={cfForm.field_type} onValueChange={(v) => setCfForm((p) => ({ ...p, field_type: v }))}>
                    <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TEXT">Text</SelectItem>
                      <SelectItem value="NUMBER">Number</SelectItem>
                      <SelectItem value="DATE">Date</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit">Create Field</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Entity</TableHead>
                    <TableHead>Label</TableHead>
                    <TableHead>Key</TableHead>
                    <TableHead>Type</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customFields.map((cf) => (
                    <TableRow key={cf.id}>
                      <TableCell><Badge variant="outline">{cf.entity_type}</Badge></TableCell>
                      <TableCell className="font-medium">{cf.field_label}</TableCell>
                      <TableCell className="font-mono text-xs">{cf.field_key}</TableCell>
                      <TableCell>{cf.field_type}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="saved_filters" className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Bookmark className="h-4 w-4" /> Create Saved Filter Preset</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleSaveFilter} className="flex flex-wrap items-end gap-3">
                <div>
                  <Label>Module</Label>
                  <Select value={sfForm.module_name} onValueChange={(v) => setSfForm((p) => ({ ...p, module_name: v }))}>
                    <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="inventory">Inventory</SelectItem>
                      <SelectItem value="invoices">Invoices</SelectItem>
                      <SelectItem value="orders">Orders</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-[200px]">
                  <Label>Preset Name</Label>
                  <Input value={sfForm.filter_name} onChange={(e) => setSfForm((p) => ({ ...p, filter_name: e.target.value }))} placeholder="Low Stock Items" />
                </div>
                <div className="min-w-[240px]">
                  <Label>Filter JSON</Label>
                  <Input value={sfForm.filter_json} onChange={(e) => setSfForm((p) => ({ ...p, filter_json: e.target.value }))} />
                </div>
                <Button type="submit">Save Preset</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Module</TableHead>
                    <TableHead>Preset Name</TableHead>
                    <TableHead>Criteria JSON</TableHead>
                    <TableHead className="text-right">Delete</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {savedFilters.map((sf) => (
                    <TableRow key={sf.id}>
                      <TableCell><Badge variant="outline">{sf.module_name}</Badge></TableCell>
                      <TableCell className="font-medium">{sf.filter_name}</TableCell>
                      <TableCell className="font-mono text-xs">{sf.filter_json}</TableCell>
                      <TableCell className="text-right">
                        <Button size="icon" variant="ghost" onClick={async () => { await productivityApi.deleteFilter(sf.id); loadAll(); }}>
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

        <TabsContent value="notes">
          <Card>
            <CardContent className="pt-6">
              <RecordNotesPanel entityType="WORKSPACE" entityId="GENERAL" />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="doc_sequences" className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Custom Document Numbering Sequences</CardTitle></CardHeader>
            <CardContent>
              <form
                className="grid sm:grid-cols-5 gap-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  await productivityApi.upsertDocSequence({
                    ...seqForm,
                    next_number: Number(seqForm.next_number),
                    pad_digits: Number(seqForm.pad_digits),
                  });
                  toast.success("Custom numbering sequence updated");
                  loadAll();
                }}
              >
                <Select value={seqForm.doc_type} onValueChange={(v) => setSeqForm({ ...seqForm, doc_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SALES">Sales Invoice</SelectItem>
                    <SelectItem value="PROFORMA">Proforma</SelectItem>
                    <SelectItem value="QUOTATION">Quotation</SelectItem>
                    <SelectItem value="RECEIPT">Receipt</SelectItem>
                  </SelectContent>
                </Select>
                <Input required placeholder="Prefix (e.g. FK)" value={seqForm.prefix} onChange={(e) => setSeqForm({ ...seqForm, prefix: e.target.value })} />
                <Input required placeholder="Separator (- or /)" value={seqForm.separator_char} onChange={(e) => setSeqForm({ ...seqForm, separator_char: e.target.value })} />
                <Input type="number" min="1" required placeholder="Next #" value={seqForm.next_number} onChange={(e) => setSeqForm({ ...seqForm, next_number: Number(e.target.value) })} />
                <Button type="submit">Save Sequence</Button>
              </form>
              <div className="mt-4 space-y-1.5 text-xs">
                {docSequences.map((s) => (
                  <div key={s.id} className="p-2 rounded border flex justify-between">
                    <span><strong>{s.doc_type}</strong> → Sample: <code>{s.prefix}{s.separator_char}{String(s.next_number).padStart(s.pad_digits, "0")}</code></span>
                    <span className="text-muted-foreground">Next #: {s.next_number}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {canManagePortalDesk && <TabsContent value="portal_desk" className="grid md:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Customer Return Requests</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {portalReturns.map((r) => (
                <div key={r.id} className="p-2.5 rounded border flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">{r.customer_name} • Order #{r.order_number}</div>
                    <div className="text-muted-foreground">{r.reason} (Refund ₹{Number(r.refund_amount || 0).toFixed(2)})</div>
                  </div>
                  {r.status === "PENDING" ? (
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={async () => { await portalApi.decideReturn(r.id, "APPROVED", "Approved by desk"); loadAll(); }}>Approve</Button>
                      <Button size="sm" variant="ghost" onClick={async () => { await portalApi.decideReturn(r.id, "REJECTED", "Outside return policy"); loadAll(); }}>Reject</Button>
                    </div>
                  ) : <Badge variant="outline">{r.status}</Badge>}
                </div>
              ))}
              {portalReturns.length === 0 && <p className="text-muted-foreground">No return requests yet.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Customer Support Tickets</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {portalTickets.map((t) => (
                <div key={t.id} className="p-2.5 rounded border flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">{t.customer_name} — {t.subject}</div>
                    <div className="text-muted-foreground">{t.message}</div>
                  </div>
                  {t.status !== "RESOLVED" ? (
                    <Button size="sm" variant="outline" onClick={async () => { await portalApi.replyTicket(t.id, "Handled by support team", "RESOLVED"); toast.success("Ticket resolved"); loadAll(); }}>Resolve</Button>
                  ) : <Badge>{t.status}</Badge>}
                </div>
              ))}
              {portalTickets.length === 0 && <p className="text-muted-foreground">No support tickets yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>}
      </Tabs>
    </div>
  );
};

export default Productivity;
