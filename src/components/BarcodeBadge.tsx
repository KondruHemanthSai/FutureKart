import { useMemo } from "react";

/**
 * Renders a deterministic scannable barcode-style SVG badge and value.
 */
export function BarcodeBadge({ value, label }: { value: string; label?: string }) {
  const bars = useMemo(() => {
    const bits: number[] = [1, 0, 1];
    for (let i = 0; i < value.length; i++) {
      const code = value.charCodeAt(i);
      for (let b = 0; b < 6; b++) {
        bits.push((code >> b) & 1);
      }
      bits.push(0);
    }
    bits.push(1, 0, 1);
    return bits;
  }, [value]);

  return (
    <div className="inline-flex flex-col items-center gap-0.5 px-2 py-1 rounded border bg-white text-black">
      <svg width={Math.max(88, bars.length * 1.5)} height="26" viewBox={`0 0 ${bars.length * 2} 26`} aria-label={`Barcode ${value}`}>
        {bars.map((bit, idx) =>
          bit ? <rect key={idx} x={idx * 2} y={0} width={1.6} height={26} fill="#111" /> : null
        )}
      </svg>
      <span className="font-mono text-[10px] tracking-wider leading-none">{label || value}</span>
    </div>
  );
}
