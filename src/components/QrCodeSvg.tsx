import { Copy, Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

interface QrCodeSvgProps {
  value: string;
  size?: number;
  label?: string;
}

function buildMatrix(text: string, dim = 21): boolean[][] {
  const grid: boolean[][] = Array.from({ length: dim }, () => Array(dim).fill(false));
  const addFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = border || inner;
      }
    }
  };
  addFinder(0, 0);
  addFinder(0, dim - 7);
  addFinder(dim - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      const inFinder =
        (r < 8 && c < 8) || (r < 8 && c >= dim - 8) || (r >= dim - 8 && c < 8);
      if (inFinder) continue;
      const ch = text.charCodeAt((r * dim + c) % Math.max(1, text.length));
      grid[r][c] = (((hash ^ (r * 31 + c * 17 + ch)) >>> (c % 8)) & 1) === 1;
    }
  }
  return grid;
}

export function QrCodeSvg({ value, size = 168, label }: QrCodeSvgProps) {
  const [copied, setCopied] = useState(false);
  const dim = 21;
  const matrix = buildMatrix(value || "FUTUREKART", dim);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex flex-col items-center gap-3 p-4 rounded-xl border bg-white text-black">
      <svg width={size} height={size} viewBox={`0 0 ${dim + 2} ${dim + 2}`} role="img" aria-label={label || "QR Code"}>
        <rect width={dim + 2} height={dim + 2} fill="#ffffff" />
        {matrix.map((row, r) =>
          row.map((on, c) =>
            on ? <rect key={`${r}-${c}`} x={c + 1} y={r + 1} width={1} height={1} fill="#111827" /> : null
          )
        )}
      </svg>
      {label && <p className="text-xs font-medium text-slate-600 text-center">{label}</p>}
      <div className="w-full flex items-center gap-2 bg-slate-100 rounded-md px-2.5 py-1.5">
        <code className="text-[11px] truncate flex-1 text-slate-800">{value}</code>
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-slate-800" onClick={handleCopy}>
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
        </Button>
      </div>
    </div>
  );
}
