import { useCallback, useEffect, useState } from "react";
import { notificationsApi } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bell, Send, RefreshCw, Play, RotateCcw, CheckCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";

const Notifications = () => {
  const [items, setItems] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [templates, setTemplates] = useState<any[]>([]);
  const [prefs, setPrefs] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [sendForm, setSendForm] = useState({
    channel: "IN_APP",
    event_type: "CUSTOM",
    recipient: "",
    title: "",
    message: "",
    template_code: "",
    simulate_failure: false,
  });

  const [tplForm, setTplForm] = useState({
    template_code: "",
    channel: "WHATSAPP",
    subject: "Payment Reminder for {{invoice_number}}",
    body_template: "Hi {{customer_name}}, balance ₹{{amount}} is pending.",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, tpls, prf] = await Promise.all([
        notificationsApi.list(),
        notificationsApi.listTemplates(),
        notificationsApi.getPreferences(),
      ]);
      setItems(listRes.notifications || []);
      setUnreadCount(listRes.unread_count || 0);
      setTemplates(tpls);
      setPrefs(prf);
    } catch (err: any) {
      toast.error(err.message || "Failed to load notifications");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await notificationsApi.send(sendForm);
      toast.success(sendForm.simulate_failure ? "Queued as FAILED (ready to test retry)" : `Sent via ${sendForm.channel}`);
      setSendForm((p) => ({ ...p, recipient: "", title: "", message: "", simulate_failure: false }));
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleRunAutomations = async () => {
    try {
      const res = await notificationsApi.runAutomations();
      toast.success(
        `Automations: ${res.overdue_reminders} overdue, ${res.low_stock_alerts} low-stock, ${res.delivery_delay_alerts} delays, ${res.auto_retried} retried`
      );
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const togglePref = async (field: string) => {
    if (!prefs) return;
    const next = { ...prefs, [field]: !prefs[field] };
    setPrefs(next);
    await notificationsApi.updatePreferences(next);
    toast.success("Preferences updated");
  };

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Bell className="h-7 w-7 text-primary" />
            Notifications &amp; Automation Engine
          </h1>
          <p className="text-sm text-muted-foreground">
            Multi-channel Email, SMS, WhatsApp Business &amp; In-App alerts ({unreadCount} unread).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={handleRunAutomations}>
            <Play className="h-4 w-4 mr-1.5" /> Run Overdue / Low-Stock / Delay Checks
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await notificationsApi.markAllRead();
              loadAll();
            }}
          >
            <CheckCheck className="h-4 w-4 mr-1.5" /> Mark All Read
          </Button>
          <Button variant="outline" size="sm" onClick={loadAll} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      <Tabs defaultValue="history" className="space-y-4">
        <TabsList>
          <TabsTrigger value="history">Inbox &amp; Delivery Log ({items.length})</TabsTrigger>
          <TabsTrigger value="compose">Send Notification</TabsTrigger>
          <TabsTrigger value="templates">Custom Templates ({templates.length})</TabsTrigger>
          <TabsTrigger value="preferences">Channel Preferences</TabsTrigger>
        </TabsList>

        <TabsContent value="history">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Channel</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>Recipient</TableHead>
                    <TableHead>Message</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((n) => (
                    <TableRow key={n.id} className={!n.is_read ? "bg-primary/5" : ""}>
                      <TableCell><Badge variant="outline">{n.channel}</Badge></TableCell>
                      <TableCell className="text-xs font-mono">{n.event_type}</TableCell>
                      <TableCell className="text-xs">{n.recipient}</TableCell>
                      <TableCell>
                        <div className="font-medium text-sm">{n.title}</div>
                        <div className="text-xs text-muted-foreground">{n.message}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={n.status === "FAILED" ? "destructive" : "default"}>
                          {n.status} {n.retry_count > 0 ? `(R${n.retry_count})` : ""}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-1">
                        {!n.is_read && (
                          <Button size="sm" variant="ghost" onClick={async () => { await notificationsApi.markRead(n.id); loadAll(); }}>
                            Read
                          </Button>
                        )}
                        {n.status === "FAILED" && (
                          <Button size="sm" variant="outline" onClick={async () => { await notificationsApi.retry(n.id); toast.success("Retry succeeded"); loadAll(); }}>
                            <RotateCcw className="h-3.5 w-3.5 mr-1" /> Retry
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

        <TabsContent value="compose">
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Send className="h-4 w-4" /> Dispatch Channel Notification</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleSend} className="space-y-3 max-w-xl">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Channel</Label>
                    <Select value={sendForm.channel} onValueChange={(v) => setSendForm((p) => ({ ...p, channel: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EMAIL" disabled>Email · provider unavailable</SelectItem>
                        <SelectItem value="SMS" disabled>SMS · provider unavailable</SelectItem>
                        <SelectItem value="WHATSAPP" disabled>WhatsApp · provider unavailable</SelectItem>
                        <SelectItem value="IN_APP">In-App</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Template (Optional)</Label>
                    <Select value={sendForm.template_code || "none"} onValueChange={(v) => setSendForm((p) => ({ ...p, template_code: v === "none" ? "" : v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Custom Message</SelectItem>
                        {templates.map((t) => <SelectItem key={t.id} value={t.template_code}>{t.template_code}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Recipient Email / Phone</Label>
                  <Input required value={sendForm.recipient} onChange={(e) => setSendForm((p) => ({ ...p, recipient: e.target.value }))} placeholder="customer@example.com or +919876543210" />
                </div>
                <div>
                  <Label>Subject / Title</Label>
                  <Input required={!sendForm.template_code} value={sendForm.title} onChange={(e) => setSendForm((p) => ({ ...p, title: e.target.value }))} />
                </div>
                <div>
                  <Label>Message</Label>
                  <Input required={!sendForm.template_code} value={sendForm.message} onChange={(e) => setSendForm((p) => ({ ...p, message: e.target.value }))} />
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" checked={sendForm.simulate_failure} onChange={(e) => setSendForm((p) => ({ ...p, simulate_failure: e.target.checked }))} />
                  Simulate gateway failure (test failed retry queue)
                </label>
                <Button type="submit">Send Notification</Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="templates" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Create Custom Notification Template</CardTitle>
              <CardDescription>Supports dynamic tokens like {"{{customer_name}}"}, {"{{invoice_number}}"}, {"{{amount}}"}</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="grid sm:grid-cols-2 gap-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  await notificationsApi.createTemplate(tplForm);
                  toast.success("Template saved");
                  setTplForm((p) => ({ ...p, template_code: "" }));
                  loadAll();
                }}
              >
                <Input required placeholder="Template Code (e.g. OVERDUE_WA)" value={tplForm.template_code} onChange={(e) => setTplForm((p) => ({ ...p, template_code: e.target.value }))} />
                <Select value={tplForm.channel} onValueChange={(v) => setTplForm((p) => ({ ...p, channel: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EMAIL">Email</SelectItem>
                    <SelectItem value="SMS">SMS</SelectItem>
                    <SelectItem value="WHATSAPP">WhatsApp</SelectItem>
                  </SelectContent>
                </Select>
                <Input required placeholder="Subject" value={tplForm.subject} onChange={(e) => setTplForm((p) => ({ ...p, subject: e.target.value }))} />
                <Input required placeholder="Body template" value={tplForm.body_template} onChange={(e) => setTplForm((p) => ({ ...p, body_template: e.target.value }))} />
                <Button type="submit" className="sm:col-span-2 w-fit">Save Template</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6 space-y-2">
              {templates.map((t) => (
                <div key={t.id} className="p-3 rounded-lg border flex items-center justify-between gap-2 text-sm">
                  <div>
                    <div className="font-semibold flex items-center gap-2">
                      <Badge variant="outline">{t.channel}</Badge> {t.template_code}
                    </div>
                    <div className="text-xs text-muted-foreground">{t.subject} — {t.body_template}</div>
                  </div>
                  <Button size="icon" variant="ghost" onClick={async () => { await notificationsApi.deleteTemplate(t.id); loadAll(); }}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preferences">
          <Card>
            <CardHeader><CardTitle className="text-base">Notification Channels &amp; Automated Events</CardTitle></CardHeader>
            <CardContent className="grid sm:grid-cols-2 gap-3 text-sm">
              {prefs &&
                [
                  ["email_enabled", "Enable Email Channel"],
                  ["sms_enabled", "Enable SMS Channel"],
                  ["whatsapp_enabled", "Enable WhatsApp Business Channel"],
                  ["in_app_enabled", "Enable In-App Notifications"],
                  ["event_invoice_created", "Invoice Generation Notifications"],
                  ["event_payment_confirmed", "Payment Confirmation Notifications"],
                  ["event_overdue_reminder", "Automated Overdue Payment Reminders"],
                  ["event_order_confirmed", "Order Confirmation Notifications"],
                  ["event_shipment_status", "Shipment Status Notifications"],
                  ["event_delivery_delay", "Delivery Delay Notifications"],
                  ["event_low_stock", "Low-Stock Alert Notifications"],
                ].map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between p-3 rounded-lg border cursor-pointer">
                    <span>{label}</span>
                    <input type="checkbox" checked={Boolean(prefs[key])} onChange={() => togglePref(key)} />
                  </label>
                ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Notifications;
