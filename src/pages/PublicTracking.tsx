import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { portalApi } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Truck, Clock, ArrowLeft } from "lucide-react";
import { toast } from "sonner";

const PublicTracking = () => {
  const { trackingNumber: paramTrack } = useParams();
  const [trackingNo, setTrackingNo] = useState(paramTrack || "");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const handleTrack = async (code: string) => {
    if (!code.trim()) return;
    setLoading(true);
    try {
      const res = await portalApi.publicTrack(code);
      setData(res);
    } catch (err: any) {
      setData(null);
      toast.error(err.message || "Tracking number not found");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (paramTrack) {
      handleTrack(paramTrack);
    }
  }, [paramTrack]);

  return (
    <div className="min-h-screen bg-background p-4 sm:p-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-2">
              <Truck className="h-7 w-7 text-primary" />
              Public Shipment Tracker
            </h1>
            <p className="text-sm text-muted-foreground">Parcel status and estimated arrival.</p>
          </div>
          <Link to="/portal">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4 mr-1" /> Customer Portal
            </Button>
          </Link>
        </div>

        <Card>
          <CardContent className="pt-6">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                handleTrack(trackingNo);
              }}
            >
              <Input
                placeholder="Enter Tracking Number (e.g. FK-TRK-20261209-1234)"
                value={trackingNo}
                onChange={(e) => setTrackingNo(e.target.value)}
              />
              <Button type="submit" disabled={loading}>
                <Search className="h-4 w-4 mr-1.5" /> {loading ? "Searching..." : "Track"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {data && (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="font-mono text-xl">{data.tracking_number}</CardTitle>
                  {data.delivered_at && <CardDescription>Delivered {String(data.delivered_at).slice(0, 10)}</CardDescription>}
                </div>
                <Badge className="text-sm px-3 py-1">{data.status}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3 rounded-lg border bg-muted/30">
                  <div className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Estimated Delivery</div>
                  <div className="font-semibold mt-1">{data.estimated_delivery_date || "Estimate unavailable"}</div>
                  {data.eta_minutes != null && <div className="text-xs text-muted-foreground">ETA ~{data.eta_minutes} mins</div>}
                </div>
                <div className="p-3 rounded-lg border bg-muted/30">
                  <div className="text-xs text-muted-foreground">Carrier / AWB</div>
                  <div className="font-semibold mt-1">{data.courier_partner || "Carrier unavailable"}</div>
                  {data.courier_awb && <div className="font-mono text-xs text-muted-foreground">{data.courier_awb}</div>}
                </div>
              </div>

              <div className="space-y-2 border-t pt-4">
                <h3 className="text-sm font-semibold">Tracking Timeline</h3>
                {(data.history || []).length === 0 && (
                  <p className="text-xs text-muted-foreground">Shipment created and queued for dispatch.</p>
                )}
                {(data.history || []).map((h: any) => (
                  <div key={h.id} className="flex items-start justify-between text-xs border-l-2 border-primary pl-3 py-1">
                    <div>
                      <span className="font-semibold">{h.status}</span>
                    </div>
                    <span className="text-muted-foreground shrink-0">{String(h.created_at || "").slice(0, 19).replace("T", " ")}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default PublicTracking;
