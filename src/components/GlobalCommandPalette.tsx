import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Search, Keyboard, ArrowRight, Globe, Moon, Sun } from "lucide-react";
import { productivityApi } from "@/lib/api";
import { LOCALES, useLocale, LocaleCode } from "@/lib/i18n";
import { useTheme } from "next-themes";

interface GlobalCommandPaletteProps {
  openSearch: boolean;
  setOpenSearch: (open: boolean) => void;
  openShortcuts: boolean;
  setOpenShortcuts: (open: boolean) => void;
}

const QUICK_ROUTES = [
  { title: "Dashboard", subtitle: "KPIs & Overview", route: "/" },
  { title: "Accounting & Tax", subtitle: "Recurring, Payment Links, Bank Recon, P&L, Tally/Zoho", route: "/accounting" },
  { title: "Inventory & Warehouse", subtitle: "Stock, Bins, Transfers, Ageing, FIFO/WAC", route: "/inventory" },
  { title: "GST Invoices", subtitle: "Create, E-Invoice IRN, E-Way Bill, UPI QR", route: "/invoices" },
  { title: "POS Billing", subtitle: "Fast checkout & invoice generation", route: "/billing" },
  { title: "Sales Orders", subtitle: "Orders, fulfilment & dispatch", route: "/orders" },
  { title: "Activity & Notes", subtitle: "Audit timeline, custom fields & saved filters", route: "/activity" },
];

export function GlobalCommandPalette({
  openSearch,
  setOpenSearch,
  openShortcuts,
  setOpenShortcuts,
}: GlobalCommandPaletteProps) {
  const navigate = useNavigate();
  const { locale, setLocale } = useLocale();
  const { theme, setTheme } = useTheme();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Array<{ kind: string; route: string; id: string; title: string; subtitle: string }>>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    let gPressedAt = 0;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpenSearch(!openSearch);
        return;
      }
      if (inInput) return;

      if (e.key === "?") {
        e.preventDefault();
        setOpenShortcuts(true);
        return;
      }

      const now = Date.now();
      if (e.key.toLowerCase() === "g") {
        gPressedAt = now;
        return;
      }
      if (now - gPressedAt < 900) {
        const k = e.key.toLowerCase();
        if (k === "d") navigate("/");
        if (k === "i") navigate("/inventory");
        if (k === "b") navigate("/billing");
        if (k === "a") navigate("/accounting");
        if (k === "o") navigate("/orders");
        gPressedAt = 0;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate, openSearch, setOpenSearch, setOpenShortcuts]);

  useEffect(() => {
    if (!openSearch) return;
    if (!query.trim()) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await productivityApi.search(query.trim());
        setResults(res.results || []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query, openSearch]);

  const jumpTo = (route: string) => {
    setOpenSearch(false);
    setQuery("");
    navigate(route);
  };

  return (
    <>
      <Dialog open={openSearch} onOpenChange={setOpenSearch}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Search className="h-4 w-4 text-primary" />
              Global Application Search
            </DialogTitle>
            <DialogDescription>
              Search products, customers, suppliers, invoices, orders, shipments, or jump to any module.
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            placeholder="Type product SKU, customer phone, invoice #, order #..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="max-h-80 overflow-y-auto space-y-2 mt-2">
            {searching && <p className="text-xs text-muted-foreground px-1">Searching workspace...</p>}
            {query.trim() && !searching && results.length === 0 && (
              <p className="text-xs text-muted-foreground px-1">No matching records found.</p>
            )}
            {results.map((hit) => (
              <button
                key={`${hit.kind}-${hit.id}`}
                type="button"
                onClick={() => jumpTo(hit.route)}
                className="w-full flex items-center justify-between p-2.5 rounded-lg border hover:bg-muted text-left transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="uppercase text-[10px]">
                      {hit.kind}
                    </Badge>
                    <span className="font-medium text-sm truncate">{hit.title}</span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">{hit.subtitle}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
              </button>
            ))}

            {!query.trim() && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground px-1">Quick Navigation</p>
                {QUICK_ROUTES.map((q) => (
                  <button
                    key={q.route}
                    type="button"
                    onClick={() => jumpTo(q.route)}
                    className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-muted text-left"
                  >
                    <div>
                      <p className="text-sm font-medium">{q.title}</p>
                      <p className="text-xs text-muted-foreground">{q.subtitle}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center justify-between pt-2 border-t text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <Globe className="h-3.5 w-3.5" />
              {LOCALES.map((loc) => (
                <Button
                  key={loc.code}
                  type="button"
                  size="sm"
                  variant={locale === loc.code ? "default" : "ghost"}
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setLocale(loc.code as LocaleCode)}
                >
                  {loc.label}
                </Button>
              ))}
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs gap-1"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              Theme
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={openShortcuts} onOpenChange={setOpenShortcuts}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Keyboard className="h-4 w-4 text-primary" />
              Keyboard Shortcuts
            </DialogTitle>
            <DialogDescription>Navigate FutureKart faster from anywhere in the app.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm">
            {[
              ["Ctrl / Cmd + K", "Open Global Search"],
              ["?", "Show Keyboard Shortcuts"],
              ["G then D", "Go to Dashboard"],
              ["G then I", "Go to Inventory & Warehouse"],
              ["G then B", "Go to POS Billing"],
              ["G then O", "Go to Sales Orders"],
              ["G then A", "Go to Accounting & Tax"],
              ["Esc", "Close active modal / drawer"],
            ].map(([keys, desc]) => (
              <div key={keys} className="flex items-center justify-between py-1.5 border-b last:border-0">
                <span className="text-muted-foreground">{desc}</span>
                <kbd className="px-2 py-0.5 text-xs rounded bg-muted border font-mono">{keys}</kbd>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
