import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { authApi, getStoredSession, portalApi } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ShoppingBag, Star, LogOut, Truck } from "lucide-react";
import { toast } from "sonner";

const CustomerPortal = () => {
  const account = getStoredSession();
  const portalToken = account?.user.role === "CUSTOMER" ? account.token : "";
  const [summary, setSummary] = useState<any>(null);
  const [returnsList, setReturnsList] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [invoiceDetail, setInvoiceDetail] = useState<Awaited<ReturnType<typeof portalApi.getInvoice>> | null>(null);
  const [portalError, setPortalError] = useState("");

  const [retForm, setRetForm] = useState({ order_id: "", order_number: "", reason: "", refund_amount: "0" });
  const [tktForm, setTktForm] = useState({ subject: "", category: "ORDER_ISSUE", priority: "MEDIUM", message: "" });
  const [fbForm, setFbForm] = useState({ shipment_id: "", tracking_number: "", rating: 5, comment: "" });

  const loadPortal = useCallback(async (tok: string) => {
    if (!tok) return;
    setPortalError("");
    try {
      const [sum, rets, tkts, fbs] = await Promise.all([
        portalApi.getSummary(tok),
        portalApi.listReturns(tok),
        portalApi.listTickets(tok),
        portalApi.listFeedback(tok),
      ]);
      setSummary(sum);
      setReturnsList(rets);
      setTickets(tkts);
      setFeedbacks(fbs);
    } catch (err: any) {
      setSummary(null);
      setReturnsList([]);
      setTickets([]);
      setFeedbacks([]);
      setPortalError(err.message || "Unable to load your portal");
    }
  }, []);

  useEffect(() => {
    if (portalToken) loadPortal(portalToken);
  }, [portalToken, loadPortal]);

  const handleInvoice = async (id: string) => {
    try {
      setInvoiceDetail(await portalApi.getInvoice(id));
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  if (!portalToken) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-muted/20">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingBag className="h-6 w-6 text-primary" /> Customer Self-Service Portal
            </CardTitle>
            <CardDescription>Sign in with your customer account. Ask the seller for an invitation if you need access.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Link to="/track"><Button className="w-full"><Truck className="mr-2 h-4 w-4" />Track a shipment</Button></Link>
            <div className="pt-2 border-t flex items-center justify-between text-xs text-muted-foreground">
              <Link to="/track" className="text-primary hover:underline flex items-center gap-1">
                <Truck className="h-3.5 w-3.5" /> Public Shipment Tracking
              </Link>
              <Link to="/auth" className="hover:underline">Customer sign in</Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const cust = summary?.customer || {};
  const invoices = summary?.invoices || [];
  const orders = summary?.orders || [];
  const payments = summary?.payments || [];
  const shipments = summary?.shipments || [];

  return (
    <div className="min-h-screen bg-background p-4 sm:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Welcome, {cust.name || "Customer"}</h1>
          <p className="text-sm text-muted-foreground">Manage invoices, payments, orders, shipment tracking, returns &amp; support.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/track"><Button variant="outline" size="sm">Track Parcel</Button></Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void authApi.signOut().finally(() => window.location.assign("/auth"))}
          >
            <LogOut className="h-4 w-4 mr-1" /> Sign Out
          </Button>
        </div>
      </div>

      {portalError && <div role="alert">{portalError} <Button onClick={() => loadPortal(portalToken)}>Retry</Button></div>}
      {!summary && !portalError && <p role="status">Loading your account…</p>}
      {summary && <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card><CardContent className="pt-5"><div className="text-xs text-muted-foreground">Outstanding Balance</div><div className="text-2xl font-bold text-rose-600">₹{Number(summary?.outstanding_balance || 0).toFixed(2)}</div></CardContent></Card>
        <Card><CardContent className="pt-5"><div className="text-xs text-muted-foreground">Total Orders</div><div className="text-2xl font-bold">{orders.length}</div></CardContent></Card>
        <Card><CardContent className="pt-5"><div className="text-xs text-muted-foreground">Invoices</div><div className="text-2xl font-bold">{invoices.length}</div></CardContent></Card>
        <Card><CardContent className="pt-5"><div className="text-xs text-muted-foreground">Shipments</div><div className="text-2xl font-bold">{shipments.length}</div></CardContent></Card>
      </div>

      <Tabs defaultValue="invoices" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="invoices">Invoices</TabsTrigger>
          <TabsTrigger value="orders">Order History</TabsTrigger>
          <TabsTrigger value="shipments">Track &amp; Rate Delivery</TabsTrigger>
          <TabsTrigger value="receipts">Payment Receipts</TabsTrigger>
          <TabsTrigger value="returns">Returns &amp; Tickets</TabsTrigger>
        </TabsList>

        <TabsContent value="invoices">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader><TableRow><TableHead>Invoice #</TableHead><TableHead>Date</TableHead><TableHead>Total</TableHead><TableHead>Due</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
                <TableBody>
                  {invoices.map((inv: any) => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-mono font-medium">{inv.invoice_number}</TableCell>
                      <TableCell>{inv.issue_date}</TableCell>
                      <TableCell>₹{Number(inv.total_amount).toFixed(2)}</TableCell>
                      <TableCell>₹{Number(inv.balance_due).toFixed(2)}</TableCell>
                      <TableCell><Badge variant={inv.status === "PAID" ? "default" : "secondary"}>{inv.status}</Badge></TableCell>
                      <TableCell className="text-right space-x-2">
                        <Button size="sm" variant="outline" onClick={() => handleInvoice(inv.id)}>View invoice</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="orders">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader><TableRow><TableHead>Order #</TableHead><TableHead>Status</TableHead><TableHead>Shipment</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
                <TableBody>
                  {orders.map((o: any) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono">#{o.order_number}</TableCell>
                      <TableCell><Badge variant="outline">{o.status}</Badge></TableCell>
                      <TableCell>{o.shipment_status || "Pending"}</TableCell>
                      <TableCell className="text-right font-semibold">₹{Number(o.total).toFixed(2)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="shipments" className="space-y-4">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader><TableRow><TableHead>Tracking #</TableHead><TableHead>Address</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Track</TableHead></TableRow></TableHeader>
                <TableBody>
                  {shipments.map((s: any) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-mono font-medium">{s.tracking_number}</TableCell>
                      <TableCell className="text-xs">{s.delivery_address}</TableCell>
                      <TableCell><Badge>{s.status}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Link to={`/track/${s.tracking_number}`}><Button size="sm" variant="outline">Live Track</Button></Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Star className="h-4 w-4 text-amber-500" /> Rate Delivery Experience</CardTitle></CardHeader>
            <CardContent>
              <form
                className="grid sm:grid-cols-4 gap-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  await portalApi.submitFeedback({
                    ...fbForm,
                    customer_id: cust.id,
                    customer_name: cust.name,
                    rating: Number(fbForm.rating),
                  }, portalToken);
                  toast.success("Delivery rating submitted!");
                  setFbForm({ shipment_id: "", tracking_number: "", rating: 5, comment: "" });
                  loadPortal(portalToken);
                }}
              >
                <Select
                  value={fbForm.shipment_id}
                  onValueChange={(v) => {
                    const sh = shipments.find((x: any) => x.id === v);
                    setFbForm((p) => ({ ...p, shipment_id: v, tracking_number: sh?.tracking_number || "" }));
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="Choose shipment" /></SelectTrigger>
                  <SelectContent>
                    {shipments.map((s: any) => <SelectItem key={s.id} value={s.id}>{s.tracking_number}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={String(fbForm.rating)} onValueChange={(v) => setFbForm((p) => ({ ...p, rating: Number(v) }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[5, 4, 3, 2, 1].map((r) => <SelectItem key={r} value={String(r)}>{r} Star(s)</SelectItem>)}
                  </SelectContent>
                </Select>
                <Input placeholder="Comments..." value={fbForm.comment} onChange={(e) => setFbForm((p) => ({ ...p, comment: e.target.value }))} />
                <Button type="submit" disabled={!fbForm.shipment_id}>Submit Rating</Button>
              </form>
              {feedbacks.length > 0 && (
                <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                  {feedbacks.map((f) => <div key={f.id}>★ {f.rating}/5 • {f.tracking_number}: {f.comment}</div>)}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="receipts">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader><TableRow><TableHead>Receipt #</TableHead><TableHead>Date</TableHead><TableHead>Mode</TableHead><TableHead>Amount</TableHead><TableHead className="text-right">Print</TableHead></TableRow></TableHeader>
                <TableBody>
                  {payments.map((p: any) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono">{p.receipt_number}</TableCell>
                      <TableCell>{p.payment_date}</TableCell>
                      <TableCell>{p.payment_mode}</TableCell>
                      <TableCell className="font-semibold">₹{Number(p.amount).toFixed(2)}</TableCell>
                      <TableCell className="text-right"><Button size="sm" variant="outline" onClick={() => window.print()}>Receipt PDF</Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="returns" className="grid md:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Submit Return Request</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form
                className="space-y-2.5"
                onSubmit={async (e) => {
                  e.preventDefault();
                  await portalApi.submitReturn({
                    ...retForm,
                    customer_id: cust.id,
                    customer_name: cust.name,
                    refund_amount: Number(retForm.refund_amount || 0),
                  }, portalToken);
                  toast.success("Return request submitted");
                  setRetForm({ order_id: "", order_number: "", reason: "", refund_amount: "0" });
                  loadPortal(portalToken);
                }}
              >
                <Select
                  value={retForm.order_id}
                  onValueChange={(v) => {
                    const o = orders.find((x: any) => x.id === v);
                    setRetForm((p) => ({ ...p, order_id: v, order_number: String(o?.order_number || ""), refund_amount: String(o?.total || 0) }));
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="Select order" /></SelectTrigger>
                  <SelectContent>{orders.map((o: any) => <SelectItem key={o.id} value={o.id}>Order #{o.order_number}</SelectItem>)}</SelectContent>
                </Select>
                <Input required placeholder="Reason for return *" value={retForm.reason} onChange={(e) => setRetForm((p) => ({ ...p, reason: e.target.value }))} />
                <Button type="submit">Request Return</Button>
              </form>
              <div className="space-y-1.5 pt-2 border-t text-xs">
                {returnsList.map((r) => (
                  <div key={r.id} className="flex justify-between p-2 rounded border">
                    <span>Order #{r.order_number}: {r.reason}</span>
                    <Badge variant="outline">{r.status}</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Support Tickets</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form
                className="space-y-2.5"
                onSubmit={async (e) => {
                  e.preventDefault();
                  await portalApi.submitTicket({ ...tktForm, customer_id: cust.id, customer_name: cust.name }, portalToken);
                  toast.success("Support ticket raised");
                  setTktForm({ subject: "", category: "ORDER_ISSUE", priority: "MEDIUM", message: "" });
                  loadPortal(portalToken);
                }}
              >
                <Input required placeholder="Subject *" value={tktForm.subject} onChange={(e) => setTktForm((p) => ({ ...p, subject: e.target.value }))} />
                <Input required placeholder="Describe your issue *" value={tktForm.message} onChange={(e) => setTktForm((p) => ({ ...p, message: e.target.value }))} />
                <Button type="submit">Raise Support Ticket</Button>
              </form>
              <div className="space-y-1.5 pt-2 border-t text-xs">
                {tickets.map((t) => (
                  <div key={t.id} className="p-2 rounded border space-y-1">
                    <div className="flex justify-between font-medium"><span>{t.subject}</span><Badge variant="outline">{t.status}</Badge></div>
                    <p className="text-muted-foreground">{t.message}</p>
                    {t.staff_reply && <p className="text-primary">Reply: {t.staff_reply}</p>}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      </>}

      <Dialog open={!!invoiceDetail} onOpenChange={(open) => { if (!open) setInvoiceDetail(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invoice {invoiceDetail?.invoice.invoice_number}</DialogTitle>
            <DialogDescription>Issued {invoiceDetail?.invoice.issue_date}</DialogDescription>
          </DialogHeader>
          {invoiceDetail && <>
            <section id="portal-invoice-copy" className="space-y-3">
              <h2>Invoice {invoiceDetail.invoice.invoice_number}</h2>
              <p>{invoiceDetail.invoice.customer_name} · {invoiceDetail.invoice.issue_date}</p>
              <ul>{invoiceDetail.items.map((item, index) => <li key={index}>
                {item.product_name} × {item.quantity} · ₹{Number(item.line_total).toFixed(2)}
              </li>)}</ul>
              <p>Total ₹{Number(invoiceDetail.invoice.total_amount).toFixed(2)}</p>
            </section>
            <Button onClick={() => {
              const copy = document.getElementById("portal-invoice-copy");
              if (!copy) return;
              const url = URL.createObjectURL(new Blob([`<!doctype html><html lang="en"><meta charset="utf-8"><body>${copy.outerHTML}</body></html>`], { type: "text/html" }));
              const anchor = document.createElement("a");
              anchor.href = url;
              anchor.download = "invoice.html";
              anchor.click();
              window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}>Download invoice</Button>
          </>}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CustomerPortal;
