import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { authApi, driverPortalApi, getStoredSession } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SignaturePad } from "@/components/SignaturePad";
import { Bike, MapPin, PackageCheck, Navigation, LogOut, AlertTriangle, RefreshCw, KeyRound } from "lucide-react";
import { toast } from "sonner";

const DriverPortal = () => {
  const staffSession = getStoredSession();
  const [driver, setDriver] = useState<any>(null);
  const [stats, setStats] = useState<any>({});
  const [parcels, setParcels] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<"active" | "completed" | "all">("active");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [vehicle, setVehicle] = useState<{ registration_number: string; vehicle_type: string } | null>(null);

  // Deliver + OTP modal
  const [deliverParcel, setDeliverParcel] = useState<any>(null);
  const [podForm, setPodForm] = useState({
    otp: "",
    pod_receiver_name: "",
    pod_notes: "",
    pod_signature_data: "",
    pod_photo_url: "",
    cod_collected: false,
    cod_collected_amount: "",
  });

  // Exception modal
  const [failParcel, setFailParcel] = useState<any>(null);
  const [failNotes, setFailNotes] = useState("");

  const activeAuthToken = staffSession?.user?.role === "DRIVER" ? staffSession.token : "";

  const loadParcels = useCallback(async (tok: string) => {
    if (!tok) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await driverPortalApi.getMyParcels(tok);
      setDriver(res.driver);
      setVehicle(res.vehicle);
      setStats(res.stats || {});
      setParcels(res.parcels || []);
    } catch (err: any) {
      setDriver(null);
      setVehicle(null);
      setStats({});
      setParcels([]);
      setLoadError(err.message || "Could not load driver parcels");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeAuthToken) loadParcels(activeAuthToken);
  }, [activeAuthToken, loadParcels]);

  const handleProgress = async (parcel: any, nextStatus: string) => {
    try {
      const res = await driverPortalApi.progressParcel(parcel.id, { status: nextStatus }, activeAuthToken);
      if (res.delivery_otp) {
        toast.success(`Out for Delivery! Customer OTP: ${res.delivery_otp}`);
      } else {
        toast.success(`Parcel ${parcel.tracking_number} → ${nextStatus}`);
      }
      loadParcels(activeAuthToken);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleShareGps = async (parcel: any) => {
    const sendCoords = async (lat: number, lng: number) => {
      await driverPortalApi.shareGps(parcel.id, {
        latitude: lat,
        longitude: lng,
        status_note: `GPS update from ${driver?.name || "Driver"}`,
      }, activeAuthToken);
      toast.success(`Live GPS shared (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      loadParcels(activeAuthToken);
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => void sendCoords(pos.coords.latitude, pos.coords.longitude).catch((error) => toast.error(error.message)),
        () => toast.error("Location unavailable. Allow location access and try again."),
        { timeout: 3000 }
      );
    } else {
      toast.error("This browser cannot share your location.");
    }
  };

  if (!activeAuthToken) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-muted/20">
        <Card className="w-full max-w-md">
          <CardHeader>
          <CardTitle className="flex items-center gap-2">
              <Bike className="h-6 w-6 text-primary" /> Delivery Boy Portal
            </CardTitle>
          <CardDescription>Driver access uses your assigned staff account so delivery records stay tied to your identity.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Link to="/auth"><Button className="min-h-11 w-full">Sign in with staff account</Button></Link>
            <div className="pt-2 border-t flex justify-between text-xs text-muted-foreground">
              <Link to="/track" className="text-primary hover:underline">Public Tracker</Link>
              <Link to="/auth" className="hover:underline">Staff sign in</Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const visibleParcels = parcels.filter((p) => {
    const isTerminal = ["DELIVERED", "CANCELLED", "RTO_DELIVERED"].includes(p.status);
    if (statusFilter === "active") return !isTerminal;
    if (statusFilter === "completed") return isTerminal;
    return true;
  });

  return (
    <div className="min-h-screen bg-background p-4 sm:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
            <Bike className="h-7 w-7 text-primary" />
            Delivery Partner — {driver?.name || "Driver"}
          </h1>
          {driver && <p className="text-xs sm:text-sm text-muted-foreground">
            Licence: {driver?.license_number || "—"} • Phone: {driver?.phone || "—"}
          </p>}
          {driver && <p className="text-sm text-muted-foreground">
            {vehicle ? `${vehicle.registration_number} · ${vehicle.vehicle_type}` : "No vehicle assigned"}
          </p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {driver && (
            <Select
              value={driver.availability_status || "AVAILABLE"}
              onValueChange={async (v: any) => {
                try {
                  const updated = await driverPortalApi.updateAvailability(v, activeAuthToken);
                  setDriver(updated);
                  toast.success(`Status updated to ${v}`);
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Could not update availability");
                }
              }}
            >
              <SelectTrigger className="h-11 w-36 sm:h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="AVAILABLE">Available</SelectItem>
                <SelectItem value="ON_TRIP">On Trip</SelectItem>
                <SelectItem value="OFF_DUTY">Off Duty</SelectItem>
              </SelectContent>
            </Select>
          )}
          <Button variant="outline" size="sm" className="h-11 w-11 sm:h-9 sm:w-9" aria-label="Refresh delivery queue" onClick={() => loadParcels(activeAuthToken)} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button variant="ghost" size="sm" onClick={async () => { await authApi.signOut(); window.location.assign("/auth"); }}>
            <LogOut className="h-4 w-4 mr-1" /> Sign Out
          </Button>
        </div>
      </div>

      {loadError && <Card><CardContent className="pt-6" role="alert">{loadError}</CardContent></Card>}
      {!driver && loading && <p role="status">Loading driver assignments…</p>}
      {driver && <>
      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">My Active Parcels</div><div className="text-2xl font-bold">{stats.active_count || 0}</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Out for Delivery</div><div className="text-2xl font-bold text-amber-600">{stats.out_for_delivery_count || 0}</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Delivered</div><div className="text-2xl font-bold text-emerald-600">{stats.delivered_count || 0}</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">COD Cash Collected</div><div className="text-2xl font-bold">₹{Number(stats.cod_collected_total || 0).toFixed(2)}</div></CardContent></Card>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(["active", "completed", "all"] as const).map((f) => (
          <Button key={f} size="sm" variant={statusFilter === f ? "default" : "outline"} onClick={() => setStatusFilter(f)} className="min-h-10 capitalize">
            {f} ({f === "active" ? stats.active_count || 0 : f === "completed" ? parcels.length - (stats.active_count || 0) : parcels.length})
          </Button>
        ))}
      </div>

      {/* Assigned Parcels Queue */}
      <div className="space-y-3">
        {visibleParcels.length === 0 && (
          <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">No assigned parcels in this view.</CardContent></Card>
        )}
        {visibleParcels.map((p) => {
          const isTerminal = ["DELIVERED", "CANCELLED", "RTO_DELIVERED"].includes(p.status);
          return (
            <Card key={p.id}>
              <CardContent className="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-sm">{p.tracking_number}</span>
                    <Badge>{p.status}</Badge>
                    {p.stop_sequence && <Badge variant="outline">Stop #{p.stop_sequence}</Badge>}
                    {p.is_cod && <Badge variant="secondary">COD ₹{Number(p.cod_amount || 0).toFixed(2)}</Badge>}
                    {p.otp_generated && !p.otp_verified && (
                      <Badge variant="outline" className="gap-1 text-amber-600"><KeyRound className="h-3 w-3" /> OTP Active</Badge>
                    )}
                  </div>
                  <div className="text-sm font-medium">{p.customer_name} • {p.package_weight_kg} kg ({p.package_count} pkg)</div>
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span>{p.pickup_address} → <strong>{p.delivery_address}</strong></span>
                  </div>
                  {p.vehicle_number && <div className="text-[11px] text-muted-foreground">Vehicle: {p.vehicle_number}</div>}
                </div>

                {!isTerminal && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" className="min-h-10" variant="outline" onClick={() => handleShareGps(p)}>
                      <Navigation className="h-3.5 w-3.5 mr-1" /> Share GPS
                    </Button>
                    {p.status === "CREATED" && (
                      <Button size="sm" className="min-h-10" variant="secondary" onClick={() => handleProgress(p, "PICKED_UP")}>Mark Picked Up</Button>
                    )}
                    {p.status === "PICKED_UP" && (
                      <Button size="sm" className="min-h-10" variant="secondary" onClick={() => handleProgress(p, "IN_TRANSIT")}>Mark In Transit</Button>
                    )}
                    {["CREATED", "PICKED_UP", "IN_TRANSIT", "RESCHEDULED"].includes(p.status) && (
                      <Button size="sm" className="min-h-10" variant="secondary" onClick={() => handleProgress(p, "OUT_FOR_DELIVERY")}>
                        Start Delivery (OTP)
                      </Button>
                    )}
                    {p.status === "OUT_FOR_DELIVERY" && <Button
                      size="sm"
                      className="min-h-10"
                      onClick={() => {
                        setDeliverParcel(p);
                        setPodForm({
                          otp: "",
                          pod_receiver_name: p.customer_name || "",
                          pod_notes: "",
                          pod_signature_data: "",
                          pod_photo_url: "",
                          cod_collected: Boolean(p.is_cod),
                          cod_collected_amount: String(p.cod_amount || ""),
                        });
                      }}
                    >
                      <PackageCheck className="h-3.5 w-3.5 mr-1" /> Deliver + POD
                    </Button>}
                    {["CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "RESCHEDULED"].includes(p.status) && <Button size="sm" variant="ghost" className="min-h-10 text-destructive" aria-label={`Report delivery issue for ${p.tracking_number}`} onClick={() => { setFailParcel(p); setFailNotes(""); }}>
                      <AlertTriangle className="h-3.5 w-3.5" />
                    </Button>}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Deliver + OTP + Signature/Photo POD Modal */}
      <Dialog open={!!deliverParcel} onOpenChange={(o) => !o && setDeliverParcel(null)}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Complete Parcel Delivery</DialogTitle>
            <DialogDescription>{deliverParcel?.tracking_number} — {deliverParcel?.customer_name}</DialogDescription>
          </DialogHeader>
          {deliverParcel && (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await driverPortalApi.completeDelivery(deliverParcel.id, {
                    ...podForm,
                    cod_collected_amount: podForm.cod_collected_amount ? Number(podForm.cod_collected_amount) : 0,
                  }, activeAuthToken);
                  toast.success("Parcel delivered & POD recorded!");
                  setDeliverParcel(null);
                  loadParcels(activeAuthToken);
                } catch (err: any) { toast.error(err.message); }
              }}
            >
              <div className="grid grid-cols-2 gap-2">
                <div><Label>Receiver Name *</Label><Input required value={podForm.pod_receiver_name} onChange={(e) => setPodForm({ ...podForm, pod_receiver_name: e.target.value })} /></div>
                <div><Label>Delivery OTP {deliverParcel.otp_generated ? "*" : "(optional)"}</Label><Input required={Boolean(deliverParcel.otp_generated)} placeholder="6-digit OTP" value={podForm.otp} onChange={(e) => setPodForm({ ...podForm, otp: e.target.value })} /></div>
              </div>
              <div>
                <Label>Customer Signature</Label>
                <SignaturePad onChange={(dataUrl) => setPodForm((p) => ({ ...p, pod_signature_data: dataUrl }))} />
              </div>
              <div>
                <Label>Delivery Photo Proof (optional)</Label>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f || f.size > 350 * 1024) return;
                    const reader = new FileReader();
                    reader.onload = () => setPodForm((p) => ({ ...p, pod_photo_url: String(reader.result || "") }));
                    reader.readAsDataURL(f);
                  }}
                />
              </div>
              {deliverParcel.is_cod && (
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={podForm.cod_collected} onChange={(e) => setPodForm({ ...podForm, cod_collected: e.target.checked })} />
                  COD Cash Collected (₹):
                  <Input type="number" className="w-28 h-7 text-xs" value={podForm.cod_collected_amount} onChange={(e) => setPodForm({ ...podForm, cod_collected_amount: e.target.value })} />
                </label>
              )}
              <Button type="submit" className="min-h-11 w-full">Confirm Delivered</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Failed Delivery / Exception Modal */}
      <Dialog open={!!failParcel} onOpenChange={(o) => !o && setFailParcel(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Report Failed Attempt — {failParcel?.tracking_number}</DialogTitle></DialogHeader>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              await driverPortalApi.progressParcel(failParcel.id, { status: "FAILED", notes: failNotes || "Customer unreachable" }, activeAuthToken);
              toast.success("Marked failed attempt");
              setFailParcel(null);
              loadParcels(activeAuthToken);
            }}
          >
            <Input required placeholder="Reason (Customer absent, wrong address...)" value={failNotes} onChange={(e) => setFailNotes(e.target.value)} />
            <Button type="submit" variant="destructive" className="w-full">Submit Failed Status</Button>
          </form>
        </DialogContent>
      </Dialog>
      </>}
    </div>
  );
};

export default DriverPortal;
