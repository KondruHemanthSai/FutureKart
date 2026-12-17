import { useState } from "react";
import { Badge } from "@/components/ui/badge";

interface MapPin {
  id: string;
  tracking_number: string;
  customer_name: string;
  status: string;
  pickup_lat: number;
  pickup_lng: number;
  delivery_lat: number;
  delivery_lng: number;
  current_lat: number;
  current_lng: number;
  eta_minutes?: number;
  stop_sequence?: number;
  vehicle_number?: string;
}

export function InteractiveRouteMap({ shipments }: { shipments: MapPin[] }) {
  const [selected, setSelected] = useState<MapPin | null>(shipments[0] || null);

  if (shipments.length === 0) {
    return (
      <div className="h-64 rounded-xl border border-dashed flex items-center justify-center text-sm text-muted-foreground">
        No active shipments to display on live map.
      </div>
    );
  }

  const allLats = shipments.flatMap((s) => [s.pickup_lat, s.delivery_lat, s.current_lat]);
  const allLngs = shipments.flatMap((s) => [s.pickup_lng, s.delivery_lng, s.current_lng]);
  const minLat = Math.min(...allLats) - 0.15;
  const maxLat = Math.max(...allLats) + 0.15;
  const minLng = Math.min(...allLngs) - 0.15;
  const maxLng = Math.max(...allLngs) + 0.15;

  const projectX = (lng: number) => 40 + ((lng - minLng) / Math.max(0.01, maxLng - minLng)) * 620;
  const projectY = (lat: number) => 270 - ((lat - minLat) / Math.max(0.01, maxLat - minLat)) * 230;

  return (
    <div className="space-y-3">
      <div className="rounded-xl border bg-slate-950 text-slate-100 p-3 overflow-hidden">
        <svg viewBox="0 0 700 300" className="w-full h-72">
          <defs>
            <pattern id="grid" width="35" height="35" patternUnits="userSpaceOnUse">
              <path d="M 35 0 L 0 0 0 35" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="700" height="300" fill="url(#grid)" />
          {shipments.map((s) => {
            const px = projectX(s.pickup_lng);
            const py = projectY(s.pickup_lat);
            const dx = projectX(s.delivery_lng);
            const dy = projectY(s.delivery_lat);
            const cx = projectX(s.current_lng);
            const cy = projectY(s.current_lat);
            const isSel = selected?.id === s.id;
            return (
              <g key={s.id} className="cursor-pointer" onClick={() => setSelected(s)}>
                <line x1={px} y1={py} x2={dx} y2={dy} stroke={isSel ? "#38bdf8" : "#475569"} strokeWidth={isSel ? 2.5 : 1.5} strokeDasharray="5,4" />
                <circle cx={px} cy={py} r={5} fill="#22c55e" />
                <circle cx={dx} cy={dy} r={6} fill="#f43f5e" />
                <circle cx={cx} cy={cy} r={8} fill="#f59e0b" stroke="#ffffff" strokeWidth={2} />
                {s.stop_sequence && (
                  <text x={dx + 9} y={dy + 4} fill="#e2e8f0" fontSize="11" fontWeight="bold">
                    #{s.stop_sequence}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 pt-2 border-t border-slate-800">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Pickup Depot</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Live Vehicle GPS</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> Delivery Stop</span>
          </div>
          {selected && (
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-slate-100 border-slate-600">{selected.tracking_number}</Badge>
              <span>{selected.customer_name}</span>
              <span>• ETA: {selected.eta_minutes ? `${selected.eta_minutes}m` : "Calculating"}</span>
              <span>• GPS ({selected.current_lat.toFixed(3)}, {selected.current_lng.toFixed(3)})</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
