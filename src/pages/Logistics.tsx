import { useCallback, useEffect, useState } from "react";
import { advancedLogisticsApi, fleetApi, hasPermission, ordersApi, shipmentsApi } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ErrorState, TableSkeleton } from "@/components/PageState";
import { SignaturePad } from "@/components/SignaturePad";
import { InteractiveRouteMap } from "@/components/InteractiveRouteMap";
import { formatCurrency } from "@/lib/utils";
import { Truck, UserCheck, Package, Plus, Search, History, AlertTriangle, MapPin, Calculator, KeyRound, Route, CheckCircle2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

const EMPTY_SHIP = {
  order_id: "",
  invoice_id: "",
  customer_name: "",
  pickup_address: "Main Warehouse, HQ",
  delivery_address: "",
  package_count: "1",
  package_weight_kg: "2.5",
  package_dimensions: "30x20x15 cm",
  distance_km: "15",
  shipping_charge: "",
  driver_id: "",
  vehicle_id: "",
  scheduled_pickup_at: "",
  estimated_delivery_date: "",
  notes: "",
};

const EMPTY_DRIVER = {
  name: "",
  phone: "",
  email: "",
  emergency_contact: "",
  license_number: "",
  license_type: "LMV",
  license_expiry: "",
  notes: "",
};

const EMPTY_VEHICLE = {
  registration_number: "",
  make_model: "",
  vehicle_type: "VAN",
  capacity_kg: "500",
  capacity_volume_cbm: "5",
  insurance_expiry: "",
  fitness_expiry: "",
  permit_expiry: "",
  notes: "",
};

const Logistics = () => {
  const canManage = hasPermission("logistics:manage");
  const [driverLinks, setDriverLinks] = useState<{ id: string; name: string; account: string; vehicle: string } | null>(null);
  const [driverAccounts, setDriverAccounts] = useState<Awaited<ReturnType<typeof fleetApi.getLinkableDriverAccounts>>>([]);
  const [savingLinks, setSavingLinks] = useState(false);

  const openDriverLinks = async (driver: { id: string; name: string; account_id?: string; assigned_vehicle_id?: string }) => {
    try {
      const accounts = await fleetApi.getLinkableDriverAccounts();
      setDriverAccounts(accounts);
      setDriverLinks({
        id: driver.id,
        name: driver.name,
        account: driver.account_id || "none",
        vehicle: driver.assigned_vehicle_id || "none",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load driver accounts");
    }
  };
  const [shipments, setShipments] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Modals
  const [shipOpen, setShipOpen] = useState(false);
  const [shipForm, setShipForm] = useState(EMPTY_SHIP);
  const [detailData, setDetailData] = useState<any>(null);
  const [statusModalShip, setStatusModalShip] = useState<any>(null);
  const [statusForm, setStatusForm] = useState({
    status: "IN_TRANSIT", location: "", notes: "", pod_receiver_name: "", pod_notes: "", failure_reason: "", rto_reason: "", new_estimated_delivery_date: "",
  });

  const [driverOpen, setDriverOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<any>(null);
  const [driverForm, setDriverForm] = useState(EMPTY_DRIVER);
  const [driverHistory, setDriverHistory] = useState<any>(null);

  const [vehicleOpen, setVehicleOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<any>(null);
  const [vehicleForm, setVehicleForm] = useState(EMPTY_VEHICLE);
  const [vehicleHistory, setVehicleHistory] = useState<any>(null);

  // P2 Advanced Logistics state
  const [zones, setZones] = useState<any[]>([]);
  const [rateCards, setRateCards] = useState<any[]>([]);
  const [liveMap, setLiveMap] = useState<any[]>([]);
  const [exceptions, setExceptions] = useState<any[]>([]);
  const [routeResult, setRouteResult] = useState<any>(null);
  const [quoteResult, setQuoteResult] = useState<any>(null);
  const [zoneForm, setZoneForm] = useState({ zone_code: "", zone_name: "", cities_csv: "", base_charge: "50", per_kg_charge: "15", per_km_charge: "3" });
  const [cardForm, setCardForm] = useState({ card_name: "", pricing_model: "HYBRID", flat_fee: "60", per_kg_rate: "12", per_km_rate: "4", zone_code: "" });
  const [quoteInput, setQuoteInput] = useState({ weight_kg: "5", distance_km: "25", zone_code: "" });
  const [podModalShip, setPodModalShip] = useState<any>(null);
  const [podForm, setPodForm] = useState({ otp: "", pod_receiver_name: "", pod_notes: "", pod_signature_data: "", pod_photo_url: "", cod_collected: false, cod_collected_amount: "" });
  const [assignModalShip, setAssignModalShip] = useState<any>(null);
  const [assignForm, setAssignForm] = useState({ driver_id: "", vehicle_id: "" });
  const [excForm, setExcForm] = useState({ shipment_id: "", reason_code: "DELAY_TRAFFIC", severity: "HIGH", description: "" });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sList, dList, vList, oList, zList, cList, mList, exList] = await Promise.all([
        shipmentsApi.list({ status: statusFilter, search: search || undefined }),
        fleetApi.getDrivers(),
        fleetApi.getVehicles(),
        ordersApi.getOrders().catch(() => []),
        advancedLogisticsApi.listZones().catch(() => []),
        advancedLogisticsApi.listRateCards().catch(() => []),
        advancedLogisticsApi.getLiveMap().catch(() => []),
        advancedLogisticsApi.listExceptions().catch(() => []),
      ]);
      setShipments(sList);
      setDrivers(dList);
      setVehicles(vList);
      setOrders(oList.filter((o: any) => String(o.status).toLowerCase() !== "cancelled"));
      setZones(zList);
      setRateCards(cList);
      setLiveMap(mList);
      setExceptions(exList);
    } catch (err: any) {
      setError(err.message || "Failed to load logistics data");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const linkedOrder = orders.find((o) => o.id === shipForm.order_id);
      const items = linkedOrder?.items?.map((i: any) => ({
        order_item_id: i.id,
        product_id: i.product_id,
        product_name: i.product_name,
        quantity: i.quantity,
      })) || [];
      await shipmentsApi.create({
        ...shipForm,
        order_id: shipForm.order_id || null,
        driver_id: shipForm.driver_id || null,
        vehicle_id: shipForm.vehicle_id || null,
        package_count: Number(shipForm.package_count || 1),
        package_weight_kg: Number(shipForm.package_weight_kg || 1),
        distance_km: Number(shipForm.distance_km || 10),
        shipping_charge: shipForm.shipping_charge ? Number(shipForm.shipping_charge) : null,
        items,
      });
      toast.success("Shipment created with tracking number");
      setShipOpen(false);
      setShipForm(EMPTY_SHIP);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleSaveDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingDriver) {
        await fleetApi.updateDriver(editingDriver.id, driverForm);
        toast.success("Driver updated");
      } else {
        await fleetApi.createDriver(driverForm);
        toast.success("Driver registered");
      }
      setDriverOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...vehicleForm,
        capacity_kg: Number(vehicleForm.capacity_kg || 500),
        capacity_volume_cbm: Number(vehicleForm.capacity_volume_cbm || 5),
      };
      if (editingVehicle) {
        await fleetApi.updateVehicle(editingVehicle.id, payload);
        toast.success("Vehicle updated");
      } else {
        await fleetApi.createVehicle(payload);
        toast.success("Vehicle registered");
      }
      setVehicleOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Logistics & Fleet Management</h1>
          <p className="text-muted-foreground">Shipments, tracking, drivers, vehicles, POD & return-to-origin handling</p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => { setEditingDriver(null); setDriverForm(EMPTY_DRIVER); setDriverOpen(true); }}>+ Driver</Button>
            <Button variant="outline" onClick={() => { setEditingVehicle(null); setVehicleForm(EMPTY_VEHICLE); setVehicleOpen(true); }}>+ Vehicle</Button>
            <Button onClick={() => { setShipForm(EMPTY_SHIP); setShipOpen(true); }} className="gap-2"><Plus className="h-4 w-4" /> Create Shipment</Button>
          </div>
        )}
      </div>

      <Tabs defaultValue="shipments" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="shipments" className="gap-1.5"><Package className="h-4 w-4" /> Shipments ({shipments.length})</TabsTrigger>
          <TabsTrigger value="live_map" className="gap-1.5"><MapPin className="h-4 w-4" /> Live GPS &amp; Route Map</TabsTrigger>
          <TabsTrigger value="rates_zones" className="gap-1.5"><Calculator className="h-4 w-4" /> Zones &amp; Rate Cards</TabsTrigger>
          <TabsTrigger value="exceptions_cod" className="gap-1.5"><AlertTriangle className="h-4 w-4" /> Exceptions &amp; COD ({exceptions.length})</TabsTrigger>
          <TabsTrigger value="drivers" className="gap-1.5"><UserCheck className="h-4 w-4" /> Drivers ({drivers.length})</TabsTrigger>
          <TabsTrigger value="vehicles" className="gap-1.5"><Truck className="h-4 w-4" /> Vehicles ({vehicles.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="shipments">
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div className="flex flex-col md:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Search tracking #, customer, driver..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-full md:w-48"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="CREATED">Created</SelectItem>
                    <SelectItem value="PICKED_UP">Picked Up</SelectItem>
                    <SelectItem value="IN_TRANSIT">In Transit</SelectItem>
                    <SelectItem value="OUT_FOR_DELIVERY">Out for Delivery</SelectItem>
                    <SelectItem value="DELIVERED">Delivered</SelectItem>
                    <SelectItem value="FAILED">Failed</SelectItem>
                    <SelectItem value="RESCHEDULED">Rescheduled</SelectItem>
                    <SelectItem value="RTO_INITIATED">RTO Initiated</SelectItem>
                    <SelectItem value="CANCELLED">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {error ? (
                <ErrorState message={error} onRetry={loadAll} />
              ) : loading ? (
                <TableSkeleton rows={5} />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Tracking #</TableHead>
                        <TableHead>Customer & Route</TableHead>
                        <TableHead>Driver & Vehicle</TableHead>
                        <TableHead className="text-right">Charge & Wt</TableHead>
                        <TableHead>ETA / Delivered</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {shipments.length === 0 ? (
                        <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No shipments created yet.</TableCell></TableRow>
                      ) : shipments.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell className="font-mono text-xs font-semibold">{s.tracking_number}</TableCell>
                          <TableCell>
                            <div className="font-medium text-sm">{s.customer_name}</div>
                            <div className="text-xs text-muted-foreground max-w-xs truncate">{s.pickup_address} → {s.delivery_address}</div>
                          </TableCell>
                          <TableCell className="text-xs">
                            <div>{s.driver_name || "Unassigned"}</div>
                            <div className="text-muted-foreground">{s.vehicle_number || "—"}</div>
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            <div className="font-semibold">{formatCurrency(s.shipping_charge)}</div>
                            <div className="text-muted-foreground">{s.package_weight_kg} kg ({s.package_count} pkg)</div>
                          </TableCell>
                          <TableCell className="text-xs">{s.delivered_at ? String(s.delivered_at).slice(0, 10) : (s.estimated_delivery_date || "—")}</TableCell>
                          <TableCell>
                            <Badge variant={s.status === "DELIVERED" ? "default" : s.status === "FAILED" || s.status === "CANCELLED" ? "destructive" : "secondary"}>
                              {s.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right space-x-1">
                            <Button size="icon" variant="ghost" title="Timeline & Details" onClick={async () => setDetailData(await shipmentsApi.getDetail(s.id))}><History className="h-4 w-4" /></Button>
                            {canManage && s.status !== "DELIVERED" && s.status !== "CANCELLED" && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setAssignModalShip(s);
                                    setAssignForm({ driver_id: s.driver_id || "", vehicle_id: s.vehicle_id || "" });
                                  }}
                                >
                                  Assign Driver
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  title="Generate Delivery OTP"
                                  onClick={async () => {
                                    const res = await advancedLogisticsApi.generateOtp(s.id);
                                    toast.success(`Delivery OTP generated: ${res.delivery_otp}`);
                                  }}
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  title="Courier provider unavailable"
                                  disabled
                                >
                                  3PL
                                </Button>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setPodModalShip(s);
                                    setPodForm({ otp: "", pod_receiver_name: s.customer_name || "", pod_notes: "", pod_signature_data: "", pod_photo_url: "", cod_collected: Boolean(s.is_cod), cod_collected_amount: String(s.cod_amount || "") });
                                  }}
                                >
                                  POD / OTP
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => {
                                  setStatusModalShip(s);
                                  setStatusForm({ status: "OUT_FOR_DELIVERY", location: "", notes: "", pod_receiver_name: "", pod_notes: "", failure_reason: "", rto_reason: "", new_estimated_delivery_date: "" });
                                }}>Status</Button>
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
        </TabsContent>

        {/* P2 TAB: LIVE MAP & ROUTE OPTIMIZATION */}
        <TabsContent value="live_map" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2"><Route className="h-4 w-4" /> Interactive Tracking Map &amp; Multi-Stop Route Optimization</CardTitle>
              <Button
                size="sm"
                onClick={async () => {
                  const res = await advancedLogisticsApi.optimizeRoute();
                  setRouteResult(res);
                  toast.success(`Optimized ${res.stops_count} stop(s) across ${res.total_distance_km} km (~${res.estimated_total_minutes} min)`);
                  loadAll();
                }}
              >
                Optimize Multi-Stop Route
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <InteractiveRouteMap shipments={liveMap} />
              {routeResult?.stops?.length > 0 && (
                <Table>
                  <TableHeader><TableRow><TableHead>Stop #</TableHead><TableHead>Tracking #</TableHead><TableHead>Customer</TableHead><TableHead>Address</TableHead><TableHead className="text-right">Leg km / ETA</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {routeResult.stops.map((st: any) => (
                      <TableRow key={st.shipment_id}>
                        <TableCell className="font-bold">#{st.stop_sequence}</TableCell>
                        <TableCell className="font-mono text-xs">{st.tracking_number}</TableCell>
                        <TableCell>{st.customer_name}</TableCell>
                        <TableCell className="text-xs">{st.delivery_address}</TableCell>
                        <TableCell className="text-right text-xs">{st.leg_distance_km} km • {st.cumulative_eta_minutes}m</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* P2 TAB: ZONES, RATE CARDS & SHIPPING CALCULATOR */}
        <TabsContent value="rates_zones" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader><CardTitle className="text-base">Shipping Charge &amp; ETA Calculator</CardTitle></CardHeader>
              <CardContent className="space-y-2.5">
                <Input type="number" step="0.1" placeholder="Weight (kg)" value={quoteInput.weight_kg} onChange={(e) => setQuoteInput({ ...quoteInput, weight_kg: e.target.value })} />
                <Input type="number" step="1" placeholder="Distance (km)" value={quoteInput.distance_km} onChange={(e) => setQuoteInput({ ...quoteInput, distance_km: e.target.value })} />
                <Input placeholder="Zone Code (optional)" value={quoteInput.zone_code} onChange={(e) => setQuoteInput({ ...quoteInput, zone_code: e.target.value })} />
                <Button
                  className="w-full"
                  onClick={async () => {
                    const q = await advancedLogisticsApi.calculateQuote({
                      weight_kg: Number(quoteInput.weight_kg),
                      distance_km: Number(quoteInput.distance_km),
                      zone_code: quoteInput.zone_code || null,
                    });
                    setQuoteResult(q);
                  }}
                >
                  Calculate Rate &amp; ETA
                </Button>
                {quoteResult && (
                  <div className="p-3 rounded-lg bg-muted text-xs space-y-1">
                    <div>Tariff: <strong>{quoteResult.pricing_source}</strong></div>
                    <div>Total Charge: <strong className="text-base text-primary">₹{Number(quoteResult.total_shipping_charge).toFixed(2)}</strong></div>
                    <div>Estimated Transit Time: <strong>{quoteResult.eta_minutes} mins</strong></div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Delivery Zones ({zones.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <form
                  className="space-y-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await advancedLogisticsApi.createZone({
                      ...zoneForm,
                      base_charge: Number(zoneForm.base_charge),
                      per_kg_charge: Number(zoneForm.per_kg_charge),
                      per_km_charge: Number(zoneForm.per_km_charge),
                    });
                    toast.success("Delivery zone added");
                    setZoneForm({ zone_code: "", zone_name: "", cities_csv: "", base_charge: "50", per_kg_charge: "15", per_km_charge: "3" });
                    loadAll();
                  }}
                >
                  <div className="grid grid-cols-2 gap-2">
                    <Input required placeholder="Code (SOUTH)" value={zoneForm.zone_code} onChange={(e) => setZoneForm({ ...zoneForm, zone_code: e.target.value })} />
                    <Input required placeholder="Zone Name" value={zoneForm.zone_name} onChange={(e) => setZoneForm({ ...zoneForm, zone_name: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Input type="number" placeholder="Base ₹" value={zoneForm.base_charge} onChange={(e) => setZoneForm({ ...zoneForm, base_charge: e.target.value })} />
                    <Input type="number" placeholder="/kg ₹" value={zoneForm.per_kg_charge} onChange={(e) => setZoneForm({ ...zoneForm, per_kg_charge: e.target.value })} />
                    <Input type="number" placeholder="/km ₹" value={zoneForm.per_km_charge} onChange={(e) => setZoneForm({ ...zoneForm, per_km_charge: e.target.value })} />
                  </div>
                  <Button type="submit" size="sm">Add Zone</Button>
                </form>
                <div className="text-xs space-y-1 pt-2 border-t">
                  {zones.map((z) => (
                    <div key={z.id} className="flex justify-between"><span><strong>{z.zone_code}</strong> • {z.zone_name}</span><span>₹{z.base_charge} + ₹{z.per_kg_charge}/kg</span></div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Rate Cards ({rateCards.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <form
                  className="space-y-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await advancedLogisticsApi.createRateCard({
                      ...cardForm,
                      flat_fee: Number(cardForm.flat_fee),
                      per_kg_rate: Number(cardForm.per_kg_rate),
                      per_km_rate: Number(cardForm.per_km_rate),
                    });
                    toast.success("Rate card saved");
                    setCardForm({ card_name: "", pricing_model: "HYBRID", flat_fee: "60", per_kg_rate: "12", per_km_rate: "4", zone_code: "" });
                    loadAll();
                  }}
                >
                  <Input required placeholder="Rate Card Name" value={cardForm.card_name} onChange={(e) => setCardForm({ ...cardForm, card_name: e.target.value })} />
                  <div className="grid grid-cols-3 gap-2">
                    <Input type="number" placeholder="Flat ₹" value={cardForm.flat_fee} onChange={(e) => setCardForm({ ...cardForm, flat_fee: e.target.value })} />
                    <Input type="number" placeholder="/kg ₹" value={cardForm.per_kg_rate} onChange={(e) => setCardForm({ ...cardForm, per_kg_rate: e.target.value })} />
                    <Input type="number" placeholder="/km ₹" value={cardForm.per_km_rate} onChange={(e) => setCardForm({ ...cardForm, per_km_rate: e.target.value })} />
                  </div>
                  <Button type="submit" size="sm">Save Rate Card</Button>
                </form>
                <div className="text-xs space-y-1 pt-2 border-t">
                  {rateCards.map((c) => (
                    <div key={c.id} className="flex justify-between"><span>{c.card_name}</span><span>₹{c.flat_fee} / ₹{c.per_kg_rate}/kg</span></div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* P2 TAB: EXCEPTIONS & COD RECONCILIATION */}
        <TabsContent value="exceptions_cod" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Delivery Exceptions ({exceptions.length})</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <form
                  className="grid grid-cols-2 gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await advancedLogisticsApi.reportException(excForm);
                    toast.success("Exception logged");
                    setExcForm({ shipment_id: "", reason_code: "DELAY_TRAFFIC", severity: "HIGH", description: "" });
                    loadAll();
                  }}
                >
                  <Select value={excForm.shipment_id} onValueChange={(v) => setExcForm({ ...excForm, shipment_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Shipment *" /></SelectTrigger>
                    <SelectContent>{shipments.map((s) => <SelectItem key={s.id} value={s.id}>{s.tracking_number}</SelectItem>)}</SelectContent>
                  </Select>
                  <Input required placeholder="Description *" value={excForm.description} onChange={(e) => setExcForm({ ...excForm, description: e.target.value })} />
                  <Button type="submit" size="sm" disabled={!excForm.shipment_id}>Report Exception</Button>
                </form>
                <div className="space-y-1.5 text-xs">
                  {exceptions.map((ex) => (
                    <div key={ex.id} className="p-2 rounded border flex items-center justify-between gap-2">
                      <div>
                        <strong>{ex.tracking_number}</strong> • {ex.reason_code}: {ex.description}
                      </div>
                      {ex.status === "OPEN" ? (
                        <Button size="sm" variant="outline" onClick={async () => { await advancedLogisticsApi.resolveException(ex.id, "Resolved"); loadAll(); }}>Resolve</Button>
                      ) : <Badge>RESOLVED</Badge>}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">COD Collections &amp; Reconciliation</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Tracking #</TableHead><TableHead>COD Amt</TableHead><TableHead>Collected</TableHead><TableHead className="text-right">Reconcile</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {shipments.filter((s) => s.is_cod).map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-mono text-xs">{s.tracking_number}</TableCell>
                        <TableCell>₹{Number(s.cod_amount || 0).toFixed(2)}</TableCell>
                        <TableCell>{s.cod_collected ? `₹${Number(s.cod_collected_amount).toFixed(2)}` : "Pending"}</TableCell>
                        <TableCell className="text-right">
                          {s.cod_reconciled ? <Badge>RECONCILED</Badge> : s.cod_collected ? (
                            <Button size="sm" onClick={async () => { await advancedLogisticsApi.reconcileCod(s.id); toast.success("COD reconciled to invoice ledger"); loadAll(); }}>Reconcile</Button>
                          ) : <span className="text-xs text-muted-foreground">Awaiting POD</span>}
                        </TableCell>
                      </TableRow>
                    ))}
                    {shipments.filter((s) => s.is_cod).length === 0 && (
                      <TableRow><TableCell colSpan={4} className="text-center py-4 text-xs text-muted-foreground">No COD shipments flagged yet.</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="drivers">
          <Card>
            <CardHeader><CardTitle>Registered Drivers</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Contact</TableHead><TableHead>Licence</TableHead><TableHead>Assignments</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                <TableBody>
                  {drivers.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-medium">
                        {d.name}
                        <div className="text-xs text-muted-foreground">{d.account_id ? "Staff login linked" : "No staff login linked"}</div>
                      </TableCell>
                      <TableCell className="text-xs"><div>{d.phone}</div><div className="text-muted-foreground">{d.email || "—"}</div></TableCell>
                      <TableCell className="text-xs">
                        <div className="font-mono">{d.license_number} ({d.license_type})</div>
                        {d.license_expiry && (
                          <div className={d.license_expiring_soon ? "text-destructive font-medium" : "text-muted-foreground"}>
                            Exp: {d.license_expiry} {d.license_expiring_soon ? "⚠" : ""}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>{d.assignment_count || 0}</TableCell>
                      <TableCell><Badge variant={d.availability_status === "AVAILABLE" ? "default" : "secondary"}>{d.availability_status}</Badge></TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button size="sm" variant="ghost" onClick={async () => setDriverHistory(await fleetApi.getDriverHistory(d.id))}>History</Button>
                        {canManage && (
                          <Button size="sm" variant="outline" onClick={() => { setEditingDriver(d); setDriverForm({ ...EMPTY_DRIVER, ...d }); setDriverOpen(true); }}>Edit</Button>
                        )}
                        {canManage && <Button size="sm" variant="outline" onClick={() => openDriverLinks(d)}>Account & vehicle</Button>}
                      </TableCell>
                    </TableRow>
                  ))}
                  {drivers.length === 0 && <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">No drivers registered.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="vehicles">
          <Card>
            <CardHeader><CardTitle>Fleet Vehicles & Document Expiry</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow><TableHead>Registration</TableHead><TableHead>Type & Capacity</TableHead><TableHead>Document Expiries</TableHead><TableHead>Assignments</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                <TableBody>
                  {vehicles.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell>
                        <div className="font-mono font-semibold">{v.registration_number}</div>
                        <div className="text-xs text-muted-foreground">{v.make_model || "—"}</div>
                      </TableCell>
                      <TableCell className="text-xs">{v.vehicle_type} • {v.capacity_kg} kg / {v.capacity_volume_cbm} cbm</TableCell>
                      <TableCell className="text-xs">
                        {(v.expiring_documents || []).length > 0 ? (
                          <Badge variant="destructive" className="gap-1"><AlertTriangle className="h-3 w-3" /> Expiring: {v.expiring_documents.join(", ")}</Badge>
                        ) : (
                          <span className="text-muted-foreground">Ins: {v.insurance_expiry || "—"}</span>
                        )}
                      </TableCell>
                      <TableCell>{v.assignment_count || 0}</TableCell>
                      <TableCell><Badge variant={v.availability_status === "AVAILABLE" ? "default" : "secondary"}>{v.availability_status}</Badge></TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button size="sm" variant="ghost" onClick={async () => setVehicleHistory(await fleetApi.getVehicleHistory(v.id))}>History</Button>
                        {canManage && (
                          <Button size="sm" variant="outline" onClick={() => { setEditingVehicle(v); setVehicleForm({ ...EMPTY_VEHICLE, ...v, capacity_kg: String(v.capacity_kg), capacity_volume_cbm: String(v.capacity_volume_cbm) }); setVehicleOpen(true); }}>Edit</Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {vehicles.length === 0 && <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">No vehicles registered.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create Shipment Dialog */}
      <Dialog open={shipOpen} onOpenChange={setShipOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Shipment</DialogTitle>
            <DialogDescription>Link an order, set pickup/delivery addresses, package specs, and assign fleet.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateShipment} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Link Sales Order (optional)</Label>
                <Select value={shipForm.order_id || "none"} onValueChange={(v) => {
                  if (v === "none") setShipForm({ ...shipForm, order_id: "" });
                  else {
                    const o = orders.find((x) => x.id === v);
                    setShipForm({
                      ...shipForm,
                      order_id: v,
                      invoice_id: o?.invoice_id || "",
                      customer_name: o?.customer_name || shipForm.customer_name,
                      delivery_address: o?.shipping_address || shipForm.delivery_address,
                    });
                  }
                }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Standalone Shipment</SelectItem>
                    {orders.map((o) => <SelectItem key={o.id} value={o.id}>Order #{o.order_number} ({o.customer_name || "Walk-in"})</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Customer / Recipient *</Label><Input required value={shipForm.customer_name} onChange={(e) => setShipForm({ ...shipForm, customer_name: e.target.value })} /></div>
            </div>
            <Input required placeholder="Pickup Address *" value={shipForm.pickup_address} onChange={(e) => setShipForm({ ...shipForm, pickup_address: e.target.value })} />
            <Input required placeholder="Delivery Address *" value={shipForm.delivery_address} onChange={(e) => setShipForm({ ...shipForm, delivery_address: e.target.value })} />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="space-y-1"><Label>Packages</Label><Input type="number" min="1" value={shipForm.package_count} onChange={(e) => setShipForm({ ...shipForm, package_count: e.target.value })} /></div>
              <div className="space-y-1"><Label>Weight (kg)</Label><Input type="number" step="0.1" min="0.1" value={shipForm.package_weight_kg} onChange={(e) => setShipForm({ ...shipForm, package_weight_kg: e.target.value })} /></div>
              <div className="space-y-1"><Label>Distance (km)</Label><Input type="number" step="1" min="0" value={shipForm.distance_km} onChange={(e) => setShipForm({ ...shipForm, distance_km: e.target.value })} /></div>
              <div className="space-y-1"><Label>Charge ₹ (auto)</Label><Input type="number" step="0.01" placeholder="Auto" value={shipForm.shipping_charge} onChange={(e) => setShipForm({ ...shipForm, shipping_charge: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Select value={shipForm.driver_id || "none"} onValueChange={(v) => setShipForm({ ...shipForm, driver_id: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Assign Driver" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned Driver</SelectItem>
                  {drivers.map((d) => <SelectItem key={d.id} value={d.id}>{d.name} ({d.availability_status})</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={shipForm.vehicle_id || "none"} onValueChange={(v) => setShipForm({ ...shipForm, vehicle_id: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Assign Vehicle" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned Vehicle</SelectItem>
                  {vehicles.map((v) => <SelectItem key={v.id} value={v.id}>{v.registration_number} ({v.vehicle_type})</SelectItem>)}
                </SelectContent>
              </Select>
              <Input type="date" title="Estimated Delivery Date" value={shipForm.estimated_delivery_date} onChange={(e) => setShipForm({ ...shipForm, estimated_delivery_date: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShipOpen(false)}>Cancel</Button>
              <Button type="submit">Create Shipment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Update Status / POD / Failure / Reschedule / RTO Dialog */}
      <Dialog open={!!statusModalShip} onOpenChange={(o) => !o && setStatusModalShip(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Shipment — {statusModalShip?.tracking_number}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await shipmentsApi.updateStatus(statusModalShip.id, statusForm);
              toast.success(`Shipment updated to ${statusForm.status}`);
              setStatusModalShip(null);
              loadAll();
            }}
            className="space-y-3"
          >
            <Select value={statusForm.status} onValueChange={(v) => setStatusForm({ ...statusForm, status: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="PICKED_UP">Picked Up</SelectItem>
                <SelectItem value="IN_TRANSIT">In Transit</SelectItem>
                <SelectItem value="OUT_FOR_DELIVERY">Out for Delivery</SelectItem>
                <SelectItem value="DELIVERED"><CheckCircle2 className="inline h-3.5 w-3.5 mr-1" /> Delivered (with POD)</SelectItem>
                <SelectItem value="FAILED">Failed Delivery</SelectItem>
                <SelectItem value="RESCHEDULED">Reschedule Delivery</SelectItem>
                <SelectItem value="RTO_INITIATED"><RotateCcw className="inline h-3.5 w-3.5 mr-1" /> Return to Origin (RTO)</SelectItem>
                <SelectItem value="RTO_DELIVERED">RTO Returned</SelectItem>
                <SelectItem value="CANCELLED">Cancel Shipment</SelectItem>
              </SelectContent>
            </Select>
            <Input placeholder="Current Hub / Location" value={statusForm.location} onChange={(e) => setStatusForm({ ...statusForm, location: e.target.value })} />
            {statusForm.status === "DELIVERED" && (
              <>
                <Input required placeholder="POD Receiver Name *" value={statusForm.pod_receiver_name} onChange={(e) => setStatusForm({ ...statusForm, pod_receiver_name: e.target.value })} />
                <Input placeholder="POD Remarks / Signature Code" value={statusForm.pod_notes} onChange={(e) => setStatusForm({ ...statusForm, pod_notes: e.target.value })} />
              </>
            )}
            {statusForm.status === "FAILED" && (
              <Input required placeholder="Failure Reason *" value={statusForm.failure_reason} onChange={(e) => setStatusForm({ ...statusForm, failure_reason: e.target.value })} />
            )}
            {statusForm.status === "RESCHEDULED" && (
              <Input required type="date" value={statusForm.new_estimated_delivery_date} onChange={(e) => setStatusForm({ ...statusForm, new_estimated_delivery_date: e.target.value })} />
            )}
            {statusForm.status === "RTO_INITIATED" && (
              <Input required placeholder="RTO Reason *" value={statusForm.rto_reason} onChange={(e) => setStatusForm({ ...statusForm, rto_reason: e.target.value })} />
            )}
            <Input placeholder="Notes" value={statusForm.notes} onChange={(e) => setStatusForm({ ...statusForm, notes: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setStatusModalShip(null)}>Cancel</Button>
              <Button type="submit">Update Status</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Shipment History Modal */}
      <Dialog open={!!detailData} onOpenChange={(o) => !o && setDetailData(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Tracking Timeline — {detailData?.shipment.tracking_number}</DialogTitle></DialogHeader>
          {detailData && (
            <div className="space-y-3 text-sm">
              {detailData.shipment.pod_receiver_name && (
                <div className="p-2.5 rounded bg-emerald-500/10 border text-xs">
                  <strong>POD Received By:</strong> {detailData.shipment.pod_receiver_name} ({detailData.shipment.pod_notes || "Signed"})
                </div>
              )}
              {(detailData.history || []).map((h: any) => (
                <div key={h.id} className="flex justify-between border-b pb-2 text-xs">
                  <div>
                    <Badge variant="outline" className="mr-2">{h.status}</Badge>
                    <span>{h.notes} {h.location ? `@ ${h.location}` : ""}</span>
                  </div>
                  <span className="text-muted-foreground">{String(h.created_at).slice(0, 19).replace("T", " ")}</span>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Driver Form Dialog */}
      <Dialog open={!!driverLinks} onOpenChange={(open) => { if (!open && !savingLinks) setDriverLinks(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Account and vehicle for {driverLinks?.name}</DialogTitle>
            <DialogDescription>Use an active driver account from Team settings. Each account and vehicle can be assigned to one driver.</DialogDescription>
          </DialogHeader>
          {driverLinks && (
            <form className="space-y-4" onSubmit={async (event) => {
              event.preventDefault();
              setSavingLinks(true);
              try {
                await fleetApi.saveDriverLinks(driverLinks.id,
                  driverLinks.account === "none" ? null : driverLinks.account,
                  driverLinks.vehicle === "none" ? null : driverLinks.vehicle);
                setDriverLinks(null);
                toast.success("Driver assignments saved");
                await loadAll();
              } catch (error) {
                toast.error(error instanceof Error ? error.message : "Could not save driver assignments");
              } finally {
                setSavingLinks(false);
              }
            }}>
              <div className="space-y-2">
                <Label htmlFor="driver-login-select">Driver login</Label>
                <Select value={driverLinks.account} onValueChange={(account) => setDriverLinks({ ...driverLinks, account })}>
                  <SelectTrigger id="driver-login-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No login linked</SelectItem>
                    {driverLinks.account !== "none" && !driverAccounts.some((account) => account.id === driverLinks.account) && (
                      <SelectItem value={driverLinks.account} disabled>Current login unavailable</SelectItem>
                    )}
                    {driverAccounts.filter((account) => !account.driver_id || account.driver_id === driverLinks.id).map((account) => (
                      <SelectItem key={account.id} value={account.id}>{account.full_name ? `${account.full_name} (${account.email})` : account.email}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="driver-vehicle-select">Assigned vehicle</Label>
                <Select value={driverLinks.vehicle} onValueChange={(vehicle) => setDriverLinks({ ...driverLinks, vehicle })}>
                  <SelectTrigger id="driver-vehicle-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No vehicle assigned</SelectItem>
                    {vehicles.filter((vehicle) => !drivers.some((driver) => driver.id !== driverLinks.id
                      && driver.assigned_vehicle_id === vehicle.id)).map((vehicle) => (
                      <SelectItem key={vehicle.id} value={vehicle.id}>{vehicle.registration_number}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" disabled={savingLinks}>{savingLinks ? "Saving…" : "Save assignments"}</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={driverOpen} onOpenChange={setDriverOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingDriver ? "Edit Driver" : "Register Driver"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSaveDriver} className="space-y-3">
            <Input required placeholder="Driver Name *" value={driverForm.name} onChange={(e) => setDriverForm({ ...driverForm, name: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <Input required placeholder="Phone *" value={driverForm.phone} onChange={(e) => setDriverForm({ ...driverForm, phone: e.target.value })} />
              <Input placeholder="Email" value={driverForm.email} onChange={(e) => setDriverForm({ ...driverForm, email: e.target.value })} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Input required placeholder="Licence # *" value={driverForm.license_number} onChange={(e) => setDriverForm({ ...driverForm, license_number: e.target.value })} />
              <Input placeholder="Type (LMV/HMV)" value={driverForm.license_type} onChange={(e) => setDriverForm({ ...driverForm, license_type: e.target.value })} />
              <Input type="date" title="Licence Expiry" value={driverForm.license_expiry} onChange={(e) => setDriverForm({ ...driverForm, license_expiry: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDriverOpen(false)}>Cancel</Button>
              <Button type="submit">Save Driver</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Vehicle Form Dialog */}
      <Dialog open={vehicleOpen} onOpenChange={setVehicleOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingVehicle ? "Edit Vehicle" : "Register Vehicle"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSaveVehicle} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Input required placeholder="Registration # *" value={vehicleForm.registration_number} onChange={(e) => setVehicleForm({ ...vehicleForm, registration_number: e.target.value })} />
              <Input placeholder="Make & Model" value={vehicleForm.make_model} onChange={(e) => setVehicleForm({ ...vehicleForm, make_model: e.target.value })} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Select value={vehicleForm.vehicle_type} onValueChange={(v) => setVehicleForm({ ...vehicleForm, vehicle_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="BIKE">Bike</SelectItem>
                  <SelectItem value="VAN">Van</SelectItem>
                  <SelectItem value="MINI_TRUCK">Mini Truck</SelectItem>
                  <SelectItem value="TRUCK">Truck</SelectItem>
                </SelectContent>
              </Select>
              <Input type="number" placeholder="Capacity kg" value={vehicleForm.capacity_kg} onChange={(e) => setVehicleForm({ ...vehicleForm, capacity_kg: e.target.value })} />
              <Input type="number" step="0.1" placeholder="Vol cbm" value={vehicleForm.capacity_volume_cbm} onChange={(e) => setVehicleForm({ ...vehicleForm, capacity_volume_cbm: e.target.value })} />
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div><Label>Insurance Exp</Label><Input type="date" value={vehicleForm.insurance_expiry} onChange={(e) => setVehicleForm({ ...vehicleForm, insurance_expiry: e.target.value })} /></div>
              <div><Label>Fitness Exp</Label><Input type="date" value={vehicleForm.fitness_expiry} onChange={(e) => setVehicleForm({ ...vehicleForm, fitness_expiry: e.target.value })} /></div>
              <div><Label>Permit Exp</Label><Input type="date" value={vehicleForm.permit_expiry} onChange={(e) => setVehicleForm({ ...vehicleForm, permit_expiry: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setVehicleOpen(false)}>Cancel</Button>
              <Button type="submit">Save Vehicle</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Driver / Vehicle Assignment History Dialog */}
      <Dialog open={!!driverHistory || !!vehicleHistory} onOpenChange={(o) => { if (!o) { setDriverHistory(null); setVehicleHistory(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {driverHistory ? `Driver History — ${driverHistory.driver.name}` : `Vehicle History — ${vehicleHistory?.vehicle.registration_number}`}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-xs">
            {((driverHistory?.assignments || vehicleHistory?.assignments) || []).map((a: any) => (
              <div key={a.id} className="flex justify-between border-b pb-1.5">
                <span><strong>{a.tracking_number}</strong> • {a.customer_name}</span>
                <Badge variant="outline">{a.status}</Badge>
              </div>
            ))}
            {((driverHistory?.assignments || vehicleHistory?.assignments) || []).length === 0 && (
              <p className="text-muted-foreground text-center py-4">No assignments yet.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* P2 OTP + Signature & Photo POD Modal */}
      <Dialog open={!!podModalShip} onOpenChange={(o) => !o && setPodModalShip(null)}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>OTP &amp; Digital Proof of Delivery</DialogTitle>
            <DialogDescription>{podModalShip?.tracking_number} — {podModalShip?.customer_name}</DialogDescription>
          </DialogHeader>
          {podModalShip && (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await advancedLogisticsApi.verifyPod(podModalShip.id, {
                    ...podForm,
                    cod_collected_amount: podForm.cod_collected_amount ? Number(podForm.cod_collected_amount) : 0,
                  });
                  toast.success("Delivery verified & POD saved!");
                  setPodModalShip(null);
                  loadAll();
                } catch (err: any) { toast.error(err.message); }
              }}
            >
              <div className="grid grid-cols-2 gap-2">
                <div><Label>Receiver Name *</Label><Input required value={podForm.pod_receiver_name} onChange={(e) => setPodForm({ ...podForm, pod_receiver_name: e.target.value })} /></div>
                <div><Label>Delivery OTP (if generated)</Label><Input placeholder="6-digit OTP" value={podForm.otp} onChange={(e) => setPodForm({ ...podForm, otp: e.target.value })} /></div>
              </div>
              <div>
                <Label>Customer Digital Signature</Label>
                <SignaturePad onChange={(dataUrl) => setPodForm((p) => ({ ...p, pod_signature_data: dataUrl }))} />
              </div>
              <div>
                <Label>Delivery Photo Proof (optional, max 300KB)</Label>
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
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={podForm.cod_collected} onChange={(e) => setPodForm({ ...podForm, cod_collected: e.target.checked })} />
                Cash-on-Delivery (COD) Collected (₹):
                <Input type="number" className="w-28 h-7 text-xs" value={podForm.cod_collected_amount} onChange={(e) => setPodForm({ ...podForm, cod_collected_amount: e.target.value })} />
              </label>
              <Button type="submit" className="w-full">Verify &amp; Mark Delivered</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Assign / Reassign Driver & Vehicle Modal */}
      <Dialog open={!!assignModalShip} onOpenChange={(o) => !o && setAssignModalShip(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Assign Delivery Boy &amp; Vehicle</DialogTitle>
            <DialogDescription>{assignModalShip?.tracking_number} — {assignModalShip?.customer_name}</DialogDescription>
          </DialogHeader>
          {assignModalShip && (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await shipmentsApi.assign(assignModalShip.id, {
                    driver_id: assignForm.driver_id,
                    vehicle_id: assignForm.vehicle_id,
                  });
                  toast.success("Shipment assignment saved");
                  setAssignModalShip(null);
                  loadAll();
                } catch (err: any) { toast.error(err.message); }
              }}
            >
              <div>
                <Label>Delivery Boy / Driver</Label>
                <Select value={assignForm.driver_id || "none"} onValueChange={(v) => setAssignForm((p) => ({ ...p, driver_id: v === "none" ? "" : v }))}>
                  <SelectTrigger><SelectValue placeholder="Choose driver" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {drivers.map((d) => <SelectItem key={d.id} value={d.id}>{d.name} ({d.availability_status})</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Vehicle (capacity validated)</Label>
                <Select value={assignForm.vehicle_id || "none"} onValueChange={(v) => setAssignForm((p) => ({ ...p, vehicle_id: v === "none" ? "" : v }))}>
                  <SelectTrigger><SelectValue placeholder="Choose vehicle" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {vehicles.map((v) => <SelectItem key={v.id} value={v.id}>{v.registration_number} ({v.capacity_kg} kg)</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" className="w-full">Save Assignment</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Logistics;
