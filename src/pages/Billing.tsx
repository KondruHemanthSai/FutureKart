import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getStoredSession, inventoryApi, ordersApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Search, Plus, Minus, Trash2, ShoppingCart, Printer, Mail, QrCode, FileText } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { formatCurrency, formatNumber } from "@/lib/utils";
import { sendOrderReceiptEmail } from "@/lib/email-service";
import { Label } from "@/components/ui/label";
import { ErrorState, TableSkeleton } from "@/components/PageState";
import { PageHeader } from "@/components/saas/PageHeader";
import { StatusBadge } from "@/components/saas/StatusBadge";
import { FormSection } from "@/components/saas/FormSection";

const Billing = () => {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [cart, setCart] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [paymentMethod, setPaymentMethod] = useState<"UPI" | "Card" | "Cash">("UPI");
  const [taxRatePct, setTaxRatePct] = useState<number>(5);
  const [discountRs, setDiscountRs] = useState<string>("0");
  const [orderNote, setOrderNote] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [showReceipt, setShowReceipt] = useState(false);
  const [lastOrder, setLastOrder] = useState<any>(null);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchProducts();
    fetchCategories();
    const session = getStoredSession();
    if (session?.user?.email) setCustomerEmail(session.user.email);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const fetchProducts = async () => {
    setLoadingProducts(true);
    setErrorMsg(null);
    try {
      const data = await inventoryApi.getProducts();
      setProducts(data || []);
    } catch (error: any) {
      setErrorMsg(error?.message || "Failed to load products for billing.");
    } finally {
      setLoadingProducts(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const data = await inventoryApi.getCategories();
      setCategories(data || []);
    } catch {}
  };

  const addToCart = (product: any) => {
    if (product.item_type !== "service" && product.stock_quantity <= 0) {
      toast.error(`${product.name} is out of stock`);
      return;
    }
    const existing = cart.find((item) => item.id === product.id);
    if (existing) {
      if (product.item_type !== "service" && existing.quantity >= product.stock_quantity) {
        toast.error(`Only ${product.stock_quantity} available for ${product.name}`);
        return;
      }
      setCart(cart.map((item) => (item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item)));
    } else {
      setCart([...cart, { ...product, quantity: 1 }]);
    }
  };

  const updateQuantity = (productId: string, change: number) => {
    setCart(
      cart
        .map((item) => {
          if (item.id !== productId) return item;
          const next = item.quantity + change;
          if (item.item_type !== "service" && next > item.stock_quantity) {
            toast.error(`Only ${item.stock_quantity} available for ${item.name}`);
            return item;
          }
          return next > 0 ? { ...item, quantity: next } : null;
        })
        .filter(Boolean)
    );
  };

  const handleBarcodeOrSearchEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || !searchTerm.trim()) return;
    const q = searchTerm.trim().toLowerCase();
    const exact = products.find(
      (p) => (p.barcode || "").toLowerCase() === q || (p.sku || "").toLowerCase() === q
    );
    if (exact) {
      e.preventDefault();
      addToCart(exact);
      setSearchTerm("");
      toast.success(`Added ${exact.name}`);
    }
  };

  const subtotal = cart.reduce((sum, item) => sum + item.selling_price * item.quantity, 0);
  const disc = Math.min(subtotal, Math.max(0, Number(discountRs || 0)));
  const taxable = Math.max(0, subtotal - disc);
  const tax = taxable * (taxRatePct / 100);
  const total = taxable + tax;

  const handleCheckout = async () => {
    if (cart.length === 0 || submitting) {
      if (cart.length === 0) toast.error("Cart is empty");
      return;
    }
    setSubmitting(true);
    const orderReference = orderNote.trim() ? `${paymentMethod} • ${orderNote.trim()}` : paymentMethod;
    try {
      const orderData = await ordersApi.createOrder(
        cart.map((item) => ({
          product_id: item.id,
          product_name: item.name,
          quantity: item.quantity,
          unit_price: item.selling_price,
        })),
        orderReference,
        undefined,
        { discount_amount: disc > 0 ? disc : undefined }
      );
      const snapshotCart = [...cart];
      fetchProducts();
      setLastOrder({ ...orderData, items: snapshotCart });
      setShowReceipt(true);
      setCart([]);
      setOrderNote("");
      setDiscountRs("0");
      toast.success(`Order #${orderData.order_number} completed`);

      if (customerEmail && customerEmail.trim()) {
        setSendingEmail(true);
        sendOrderReceiptEmail(customerEmail, {
          orderNumber: orderData.order_number,
          billDate: new Date(orderData.created_at).toLocaleString(),
          items: snapshotCart.map((i) => ({
            name: i.name,
            quantity: i.quantity,
            price: i.selling_price,
            total: i.selling_price * i.quantity,
          })),
          subtotal,
          tax,
          total,
        })
          .then((ok) => ok && toast.success(`Receipt sent to ${customerEmail}`))
          .catch(() => {})
          .finally(() => setSendingEmail(false));
      }
    } catch (error: any) {
      toast.error(error.message || "Error creating order");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProducts = products.filter((p) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      !q ||
      (p.name || "").toLowerCase().includes(q) ||
      (p.sku || "").toLowerCase().includes(q) ||
      (p.barcode || "").toLowerCase().includes(q);
    const matchesCat = selectedCategory === "all" || p.category_id === selectedCategory;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4">
      <PageHeader
        title="Billing & POS"
        description="Fast counter checkout with SKU/barcode scanning and instant receipting."
        breadcrumbs={[{ label: "Sales" }, { label: "Billing / POS" }]}
        actions={
          <Button asChild variant="outline" size="sm" className="h-8 gap-1.5">
            <Link to="/invoices"><FileText className="h-3.5 w-3.5" /> Tax Invoice Builder</Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Product Selector (Left) */}
        <Card className="lg:col-span-7 shadow-soft">
          <CardHeader className="space-y-3 pb-3">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                placeholder="Search item, SKU or scan barcode + Enter (F2)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={handleBarcodeOrSearchEnter}
                className="pl-9 pr-9 h-9 bg-background"
              />
              <QrCode className="absolute right-3 top-2.5 h-4 w-4 text-muted-foreground" />
            </div>
            <div className="flex gap-1.5 flex-wrap">
              <Button variant={selectedCategory === "all" ? "default" : "outline"} onClick={() => setSelectedCategory("all")} size="sm" className="h-7 text-xs">
                All
              </Button>
              {categories.map((cat) => (
                <Button
                  key={cat.id}
                  variant={selectedCategory === cat.id ? "default" : "outline"}
                  onClick={() => setSelectedCategory(cat.id)}
                  size="sm"
                  className="h-7 text-xs"
                >
                  {cat.name}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {errorMsg ? (
              <ErrorState title="Could not load products" message={errorMsg} onRetry={fetchProducts} />
            ) : loadingProducts ? (
              <TableSkeleton rows={4} />
            ) : filteredProducts.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground py-12">No products match your search.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[64vh] overflow-y-auto pr-1">
                {filteredProducts.map((product) => {
                  const outOfStock = product.item_type !== "service" && product.stock_quantity <= 0;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => addToCart(product)}
                      className="text-left p-3 rounded-lg border bg-background hover:border-primary/60 hover:bg-muted/30 transition-colors disabled:opacity-50 flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <div className="min-w-0">
                          <div className="font-medium text-sm truncate">{product.name}</div>
                          <div className="text-[11px] font-mono text-muted-foreground">{product.sku}</div>
                        </div>
                        <StatusBadge status={outOfStock ? "OUT_OF_STOCK" : "IN_STOCK"} />
                      </div>
                      <div className="flex items-center justify-between w-full pt-1 border-t border-border/50">
                        <span className="font-semibold text-sm tabular-nums text-foreground">
                          {formatCurrency(product.selling_price)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {product.item_type === "service" ? "Service" : `${formatNumber(product.stock_quantity)} in stock`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Cart & Checkout Summary (Right) */}
        <Card className="lg:col-span-5 shadow-soft lg:sticky lg:top-20">
          <CardHeader className="pb-3 flex-row items-center justify-between space-y-0 border-b">
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-primary" />
              Cart ({cart.reduce((s, i) => s + i.quantity, 0)})
            </CardTitle>
            {cart.length > 0 && (
              <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground" onClick={() => setCart([])}>
                Clear
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            {/* Cart Lines */}
            <div className="max-h-60 overflow-y-auto space-y-2">
              {cart.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted-foreground border border-dashed rounded-md">
                  Select products on the left or scan barcode to begin checkout.
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 p-2.5 rounded-md border bg-muted/20">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{item.name}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatCurrency(item.selling_price)} × {item.quantity} ={" "}
                        <strong className="text-foreground">{formatCurrency(item.selling_price * item.quantity)}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => updateQuantity(item.id, -1)}>
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="w-7 text-center text-xs font-semibold tabular-nums">{item.quantity}</span>
                      <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => updateQuantity(item.id, 1)}>
                        <Plus className="h-3 w-3" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => setCart(cart.filter((c) => c.id !== item.id))}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Payment Mode */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Payment Method</Label>
              <div className="grid grid-cols-3 gap-1.5">
                {(["UPI", "Card", "Cash"] as const).map((mode) => (
                  <Button
                    key={mode}
                    type="button"
                    size="sm"
                    variant={paymentMethod === mode ? "default" : "outline"}
                    className="h-8 text-xs"
                    onClick={() => setPaymentMethod(mode)}
                  >
                    {mode}
                  </Button>
                ))}
              </div>
            </div>

            {/* Collapsible Optional Tax / Discount / Receipt Email */}
            <FormSection title="Optional Discount, Tax & Email Receipt" collapsible defaultOpen={false}>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Discount (₹)</Label>
                  <Input type="number" min="0" step="1" className="h-8 text-xs" value={discountRs} onChange={(e) => setDiscountRs(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">GST Rate (%)</Label>
                  <Input type="number" min="0" max="28" className="h-8 text-xs" value={taxRatePct} onChange={(e) => setTaxRatePct(Number(e.target.value || 0))} />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Order Reference / Counter Note</Label>
                <Input className="h-8 text-xs" placeholder="Counter 1, Walk-in..." value={orderNote} onChange={(e) => setOrderNote(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs flex items-center gap-1"><Mail className="h-3 w-3" /> Email Receipt</Label>
                <Input type="email" className="h-8 text-xs" placeholder="customer@example.com" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
              </div>
            </FormSection>

            {/* Totals & Primary Complete Checkout */}
            <div className="space-y-2 border-t pt-3">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(subtotal)}</span>
              </div>
              {disc > 0 && (
                <div className="flex justify-between text-xs text-emerald-600">
                  <span>Discount</span>
                  <span className="tabular-nums">-{formatCurrency(disc)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>GST ({taxRatePct}%)</span>
                <span className="tabular-nums">{formatCurrency(tax)}</span>
              </div>
              <Separator />
              <div className="flex justify-between items-baseline py-1">
                <span className="text-sm font-semibold">Total Payable</span>
                <span className="text-2xl font-bold text-primary tabular-nums">{formatCurrency(total)}</span>
              </div>
              <Button className="w-full h-10 font-semibold" onClick={handleCheckout} disabled={cart.length === 0 || submitting || sendingEmail}>
                {submitting ? "Completing Sale..." : `Complete Sale • ${formatCurrency(total)}`}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Clean Receipt Dialog */}
      <Dialog open={showReceipt} onOpenChange={setShowReceipt}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span>Receipt #{lastOrder?.order_number}</span>
              <StatusBadge status="COMPLETED" />
            </DialogTitle>
          </DialogHeader>
          {lastOrder && (
            <div className="space-y-3 text-sm">
              <div className="text-xs text-muted-foreground flex justify-between">
                <span>{new Date(lastOrder.created_at).toLocaleString()}</span>
                <span>{lastOrder.table_number || paymentMethod}</span>
              </div>
              <Separator />
              <div className="space-y-1.5">
                {lastOrder.items.map((item: any) => (
                  <div key={item.id} className="flex justify-between text-xs">
                    <span>{item.name} × {formatNumber(item.quantity)}</span>
                    <span className="tabular-nums">{formatCurrency(item.selling_price * item.quantity)}</span>
                  </div>
                ))}
              </div>
              <Separator />
              <div className="space-y-1 text-xs">
                <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{formatCurrency(lastOrder.subtotal)}</span></div>
                <div className="flex justify-between"><span>GST</span><span className="tabular-nums">{formatCurrency(lastOrder.tax)}</span></div>
                <div className="flex justify-between text-base font-bold pt-1">
                  <span>Total</span>
                  <span className="text-primary tabular-nums">{formatCurrency(lastOrder.total)}</span>
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button className="flex-1" onClick={() => window.print()}><Printer className="h-4 w-4 mr-1.5" /> Print Bill</Button>
                <Button variant="outline" className="flex-1" onClick={() => setShowReceipt(false)}>Done</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Billing;
