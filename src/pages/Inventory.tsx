import { useCallback, useEffect, useState } from "react";
import { advancedInventoryApi, hasPermission, inventoryApi, inventoryOpsApi, productivityApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Plus, Search, Pencil, Trash2, Download, Upload, PackagePlus, ArrowUpDown,
  ChevronLeft, ChevronRight, Archive, RotateCcw, Warehouse, CalendarClock, Lock, ClipboardCheck,
  QrCode, ArrowLeftRight, Clock, Bookmark, CheckCircle2, XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { formatCurrency, formatNumber } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorState, TableSkeleton } from "@/components/PageState";
import { BarcodeBadge } from "@/components/BarcodeBadge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { productSchema } from "@/lib/validations/product";

const EMPTY_FORM = {
  name: "",
  sku: "",
  description: "",
  category_id: "",
  subcategory_id: "",
  item_type: "product",
  hsn_sac_code: "",
  image_url: "",
  unit: "pcs",
  supplier: "",
  cost_price: "",
  selling_price: "",
  wholesale_price: "",
  tax_rate: "5",
  tax_exempt: false,
  variants_json: "",
  availability_status: "available",
  barcode: "",
  opening_stock: "",
  stock_quantity: "",
  low_stock_threshold: "10",
};

const Inventory = () => {
  const canEdit = hasPermission("inventory:edit");
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [warehouseStock, setWarehouseStock] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [valuation, setValuation] = useState<any>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState<"all" | "in_stock" | "low_stock" | "out_of_stock">("all");
  const [showArchived, setShowArchived] = useState(false);
  const [sortField, setSortField] = useState<"name" | "stock" | "price">("name");
  const [sortAsc, setSortAsc] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const [confirmDeleteProduct, setConfirmDeleteProduct] = useState<any>(null);
  const [confirmDeleteCategory, setConfirmDeleteCategory] = useState<{ id: string; name: string } | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [restockTarget, setRestockTarget] = useState<any>(null);
  const [restockAmount, setRestockAmount] = useState("10");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryDescription, setNewCategoryDescription] = useState("");
  const [newCategoryParentId, setNewCategoryParentId] = useState("");
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [formData, setFormData] = useState(EMPTY_FORM);

  // Ops state
  const [mvForm, setMvForm] = useState({ product_id: "", warehouse_id: "", movement_type: "STOCK_IN", quantity: "1", reference_no: "", notes: "" });
  const [whForm, setWhForm] = useState({ code: "", name: "", city: "", address: "" });
  const [batchForm, setBatchForm] = useState({ product_id: "", warehouse_id: "", batch_number: "", mfg_date: "", expiry_date: "", quantity: "10" });
  const [resForm, setResForm] = useState({ product_id: "", quantity: "1", reference_no: "", ttl_hours: "24" });
  const [reconCounts, setReconCounts] = useState<Record<string, string>>({});

  // P2 Advanced Warehouse & Productivity state
  const [bins, setBins] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [ageingRows, setAgeingRows] = useState<any[]>([]);
  const [valMethods, setValMethods] = useState<any[]>([]);
  const [adjRequests, setAdjRequests] = useState<any[]>([]);
  const [savedFilters, setSavedFilters] = useState<any[]>([]);
  const [scanCode, setScanCode] = useState("");
  const [binForm, setBinForm] = useState({ warehouse_id: "", bin_code: "", aisle: "", rack: "", product_id: "", capacity_units: "100" });
  const [trfForm, setTrfForm] = useState({ from_warehouse_id: "", to_warehouse_id: "", product_id: "", quantity: "1", notes: "" });
  const [adjForm, setAdjForm] = useState({ product_id: "", warehouse_id: "", adjustment_type: "DAMAGED", quantity_delta: "-1", reason: "" });
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [importValidation, setImportValidation] = useState<any>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [prods, cats, whs, whStock, mvs, bats, resv, val, binRows, trfRows, ageRows, valM, adjReqs, sfs] = await Promise.all([
        inventoryApi.getProducts({ archived: showArchived }),
        inventoryApi.getCategories(),
        inventoryOpsApi.getWarehouses().catch(() => []),
        inventoryOpsApi.getWarehouseStock().catch(() => []),
        inventoryOpsApi.getMovements().catch(() => []),
        inventoryOpsApi.getBatches().catch(() => []),
        inventoryOpsApi.getReservations().catch(() => []),
        inventoryOpsApi.getValuation().catch(() => null),
        advancedInventoryApi.listBins().catch(() => []),
        advancedInventoryApi.listTransfers().catch(() => []),
        advancedInventoryApi.getAgeingReport().catch(() => []),
        advancedInventoryApi.getValuationMethods().catch(() => []),
        advancedInventoryApi.listAdjustmentRequests().catch(() => []),
        productivityApi.listSavedFilters("inventory").catch(() => []),
      ]);
      setProducts(prods || []);
      setCategories(cats || []);
      setWarehouses(whs || []);
      setWarehouseStock(whStock || []);
      setMovements(mvs || []);
      setBatches(bats || []);
      setReservations(resv || []);
      setValuation(val);
      setBins(binRows || []);
      setTransfers(trfRows || []);
      setAgeingRows(ageRows || []);
      setValMethods(valM || []);
      setAdjRequests(adjReqs || []);
      setSavedFilters(sfs || []);
    } catch (err: any) {
      const msg = err.message || "Error loading inventory";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [showArchived]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const resetForm = () => {
    setFormData(EMPTY_FORM);
    setEditingProduct(null);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      toast.error("Image must be under 512 KB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setFormData((prev) => ({ ...prev, image_url: String(reader.result || "") }));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const productData = {
      name: formData.name,
      sku: formData.sku,
      description: formData.description || undefined,
      category_id: formData.category_id || undefined,
      supplier: formData.supplier || undefined,
      cost_price: parseFloat(formData.cost_price) || 0,
      selling_price: parseFloat(formData.selling_price),
      stock_quantity: formData.item_type === "service" ? 0 : parseInt(formData.stock_quantity) || 0,
      low_stock_threshold: parseInt(formData.low_stock_threshold) || 10,
    };

    const validation = productSchema.safeParse(productData);
    if (!validation.success) {
      toast.error(validation.error.errors[0].message);
      return;
    }

    const payload = {
      ...validation.data,
      category_id: formData.category_id || null,
      subcategory_id: formData.subcategory_id || null,
      item_type: formData.item_type,
      hsn_sac_code: formData.hsn_sac_code || null,
      image_url: formData.image_url || null,
      unit: formData.unit || "pcs",
      wholesale_price: parseFloat(formData.wholesale_price) || 0,
      tax_rate: formData.tax_exempt ? 0 : parseFloat(formData.tax_rate) || 0,
      tax_exempt: formData.tax_exempt,
      variants_json: formData.variants_json || null,
      availability_status: formData.availability_status,
      barcode: formData.barcode || null,
      opening_stock: formData.item_type === "service" ? 0 : parseInt(formData.opening_stock || formData.stock_quantity) || 0,
    };

    try {
      if (editingProduct) {
        await inventoryApi.updateProduct(editingProduct.id, payload);
        toast.success("Item updated");
      } else {
        await inventoryApi.createProduct(payload);
        toast.success("Item created");
      }
      setIsDialogOpen(false);
      resetForm();
      fetchAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleEdit = (p: any) => {
    setEditingProduct(p);
    setFormData({
      name: p.name || "",
      sku: p.sku || "",
      description: p.description || "",
      category_id: p.category_id || "",
      subcategory_id: p.subcategory_id || "",
      item_type: p.item_type || "product",
      hsn_sac_code: p.hsn_sac_code || "",
      image_url: p.image_url || "",
      unit: p.unit || "pcs",
      supplier: p.supplier || "",
      cost_price: String(p.cost_price ?? 0),
      selling_price: String(p.selling_price ?? 0),
      wholesale_price: String(p.wholesale_price ?? 0),
      tax_rate: String(p.tax_rate ?? 5),
      tax_exempt: Boolean(p.tax_exempt),
      variants_json: p.variants_json || "",
      availability_status: p.availability_status || "available",
      barcode: p.barcode || "",
      opening_stock: String(p.opening_stock ?? p.stock_quantity ?? 0),
      stock_quantity: String(p.stock_quantity ?? 0),
      low_stock_threshold: String(p.low_stock_threshold ?? 10),
    });
    setIsDialogOpen(true);
  };

  const handleBulkImport = async () => {
    const lines = importText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return;
    const dataLines = lines[0].toLowerCase().startsWith("name,") ? lines.slice(1) : lines;
    const rows = dataLines.map((line) => {
      const [name, sku, selling_price, cost_price, stock_quantity, unit, hsn_sac_code, tax_rate] = line.split(",").map((s) => s.trim());
      return {
        name,
        sku,
        selling_price: Number(selling_price || 1),
        cost_price: Number(cost_price || 0),
        stock_quantity: Number(stock_quantity || 0),
        opening_stock: Number(stock_quantity || 0),
        unit: unit || "pcs",
        hsn_sac_code: hsn_sac_code || undefined,
        tax_rate: Number(tax_rate || 5),
      };
    });
    try {
      const res = await inventoryApi.bulkImportProducts(rows);
      toast.success(`Imported ${res.imported_count} items (skipped ${res.skipped_count})`);
      setImportOpen(false);
      setImportText("");
      fetchAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleExportCsv = () => {
    const headers = ["Name", "SKU", "Barcode", "Type", "Unit", "HSN/SAC", "Category", "Cost Price", "Selling Price", "Wholesale Price", "Tax %", "Stock", "Reserved", "Low Threshold"];
    const escape = (v: unknown) => {
      const s = String(v ?? "");
      return s.includes(",") || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = filteredProducts.map((p) =>
      [
        p.name, p.sku, p.barcode || "", p.item_type || "product", p.unit || "pcs", p.hsn_sac_code || "",
        p.categories?.name || "", p.cost_price ?? 0, p.selling_price ?? 0, p.wholesale_price ?? 0,
        p.tax_rate ?? 5, p.stock_quantity ?? 0, p.reserved_quantity ?? 0, p.low_stock_threshold ?? 0,
      ].map(escape).join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `futurekart-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      await inventoryApi.createCategory({
        name: newCategoryName.trim(),
        description: newCategoryDescription.trim() || null,
        parent_id: newCategoryParentId || null,
      });
      toast.success("Category created");
      setNewCategoryName("");
      setNewCategoryDescription("");
      setNewCategoryParentId("");
      setIsCategoryDialogOpen(false);
      fetchAll();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const toggleSort = (field: "name" | "stock" | "price") => {
    if (sortField === field) setSortAsc(!sortAsc);
    else {
      setSortField(field);
      setSortAsc(true);
    }
    setCurrentPage(1);
  };

  const filteredProducts = products.filter((p) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      !term ||
      (p.name || "").toLowerCase().includes(term) ||
      (p.sku || "").toLowerCase().includes(term) ||
      (p.barcode || "").toLowerCase().includes(term) ||
      (p.hsn_sac_code || "").toLowerCase().includes(term) ||
      (p.categories?.name || "").toLowerCase().includes(term);

    const matchesCategory = categoryFilter === "all" || p.category_id === categoryFilter;
    const matchesType = typeFilter === "all" || (p.item_type || "product") === typeFilter;
    const qty = Number(p.stock_quantity || 0);
    const threshold = Number(p.low_stock_threshold || 0);
    const matchesStock =
      stockFilter === "all" ||
      (stockFilter === "out_of_stock" && qty === 0 && p.item_type !== "service") ||
      (stockFilter === "low_stock" && qty > 0 && qty <= threshold && p.item_type !== "service") ||
      (stockFilter === "in_stock" && (p.item_type === "service" || qty > threshold));

    return matchesSearch && matchesCategory && matchesType && matchesStock;
  });

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    let cmp = 0;
    if (sortField === "stock") cmp = Number(a.stock_quantity || 0) - Number(b.stock_quantity || 0);
    else if (sortField === "price") cmp = Number(a.selling_price || 0) - Number(b.selling_price || 0);
    else cmp = String(a.name || "").localeCompare(String(b.name || ""));
    return sortAsc ? cmp : -cmp;
  });

  const totalPages = Math.max(1, Math.ceil(sortedProducts.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = sortedProducts.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);
  const topCategories = categories.filter((c) => !c.parent_id);
  const subCategories = categories.filter((c) => c.parent_id === formData.category_id);

  return (
    <div className="p-6 md:p-8 space-y-6">
      {errorMsg && <ErrorState title="Could not load inventory" message={errorMsg} onRetry={fetchAll} />}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Inventory & Warehouse Control</h1>
          <p className="text-muted-foreground">
            Products, services, HSN/SAC, barcodes, multi-warehouse stock, batches & reconciliation
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="gap-2" onClick={handleExportCsv} disabled={filteredProducts.length === 0}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          {canEdit && (
            <>
              <Button variant="outline" className="gap-2" onClick={() => setImportOpen(true)}>
                <Upload className="h-4 w-4" /> Bulk Import
              </Button>
              <Dialog open={isCategoryDialogOpen} onOpenChange={setIsCategoryDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" className="gap-2"><Plus className="h-4 w-4" /> Categories</Button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>Categories & Subcategories</DialogTitle>
                    <DialogDescription>Create categories or nest a subcategory under a parent.</DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleCreateCategory} className="space-y-3">
                    <Input placeholder="Category Name *" required value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} />
                    <Select value={newCategoryParentId || "none"} onValueChange={(v) => setNewCategoryParentId(v === "none" ? "" : v)}>
                      <SelectTrigger><SelectValue placeholder="Parent Category (optional)" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Top-level Category</SelectItem>
                        {topCategories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Input placeholder="Description (optional)" value={newCategoryDescription} onChange={(e) => setNewCategoryDescription(e.target.value)} />
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={() => setIsCategoryDialogOpen(false)}>Cancel</Button>
                      <Button type="submit">Create</Button>
                    </div>
                  </form>
                  {categories.length > 0 && (
                    <div className="pt-3 border-t max-h-40 overflow-y-auto space-y-1">
                      {categories.map((cat) => (
                        <div key={cat.id} className="flex items-center justify-between text-xs py-1 px-2 rounded bg-muted/40">
                          <span>{cat.parent_id ? `↳ ${cat.name}` : cat.name}</span>
                          <Button size="icon" variant="ghost" className="h-6 w-6 text-destructive" onClick={() => setConfirmDeleteCategory({ id: cat.id, name: cat.name })}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </DialogContent>
              </Dialog>
              <Button className="gap-2" onClick={() => { resetForm(); setIsDialogOpen(true); }}>
                <Plus className="h-4 w-4" /> Add Product / Service
              </Button>
            </>
          )}
        </div>
      </div>

      {valuation && (
        <div className="grid gap-4 md:grid-cols-5">
          <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Active SKUs / Units</CardTitle></CardHeader><CardContent className="text-xl font-bold">{valuation.total_skus} / {formatNumber(valuation.total_units)}</CardContent></Card>
          <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Cost Valuation</CardTitle></CardHeader><CardContent className="text-xl font-bold">{formatCurrency(valuation.cost_valuation)}</CardContent></Card>
          <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Retail Valuation</CardTitle></CardHeader><CardContent className="text-xl font-bold text-primary">{formatCurrency(valuation.retail_valuation)}</CardContent></Card>
          <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Reserved Units</CardTitle></CardHeader><CardContent className="text-xl font-bold">{valuation.reserved_units}</CardContent></Card>
          <Card><CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Expiring Batches (30d)</CardTitle></CardHeader><CardContent className={`text-xl font-bold ${valuation.expiring_soon_batches > 0 ? "text-amber-600" : ""}`}>{valuation.expiring_soon_batches}</CardContent></Card>
        </div>
      )}

      <Tabs defaultValue="catalog" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="catalog">Catalog ({products.length})</TabsTrigger>
          <TabsTrigger value="movements">Stock Movements ({movements.length})</TabsTrigger>
          <TabsTrigger value="warehouses" className="gap-1.5"><Warehouse className="h-3.5 w-3.5" /> Warehouses ({warehouses.length})</TabsTrigger>
          <TabsTrigger value="transfers_bins" className="gap-1.5"><ArrowLeftRight className="h-3.5 w-3.5" /> Transfers & Bins ({transfers.length}/{bins.length})</TabsTrigger>
          <TabsTrigger value="batches" className="gap-1.5"><CalendarClock className="h-3.5 w-3.5" /> Batches & Expiry ({batches.length})</TabsTrigger>
          <TabsTrigger value="reservations" className="gap-1.5"><Lock className="h-3.5 w-3.5" /> Reservations ({reservations.length})</TabsTrigger>
          <TabsTrigger value="ageing_valuation" className="gap-1.5"><Clock className="h-3.5 w-3.5" /> Ageing & FIFO/WAC</TabsTrigger>
          <TabsTrigger value="adjustments" className="gap-1.5"><CheckCircle2 className="h-3.5 w-3.5" /> Adjustment Approvals ({adjRequests.length})</TabsTrigger>
          {canEdit && <TabsTrigger value="reconcile" className="gap-1.5"><ClipboardCheck className="h-3.5 w-3.5" /> Stock Reconciliation</TabsTrigger>}
        </TabsList>

        {/* TAB 1: CATALOG */}
        <TabsContent value="catalog">
          <Card>
            <CardContent className="pt-6 space-y-4">
              {/* P2 Quick Barcode/QR Scanner & Saved Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
                <form
                  className="flex items-center gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!scanCode.trim()) return;
                    try {
                      const hit = await advancedInventoryApi.scanBarcode(scanCode.trim());
                      setSearchTerm(hit.sku || hit.barcode || hit.name);
                      toast.success(`Scanned: ${hit.name} (Stock: ${hit.stock_quantity})`);
                    } catch (err: any) {
                      toast.error(err.message || "Barcode/SKU not found");
                    }
                  }}
                >
                  <QrCode className="h-4 w-4 text-primary shrink-0" />
                  <Input
                    className="h-8 w-56 text-xs"
                    placeholder="Scan Barcode / SKU & Enter..."
                    value={scanCode}
                    onChange={(e) => setScanCode(e.target.value)}
                  />
                  <Button type="submit" size="sm" variant="secondary" className="h-8 text-xs">Scan</Button>
                </form>
                <div className="flex flex-wrap items-center gap-1.5">
                  {savedFilters.map((sf) => (
                    <Button
                      key={sf.id}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      onClick={() => {
                        try {
                          const parsed = JSON.parse(sf.filter_json || "{}");
                          if (parsed.stockFilter) setStockFilter(parsed.stockFilter);
                          if (parsed.categoryFilter) setCategoryFilter(parsed.categoryFilter);
                          if (parsed.typeFilter) setTypeFilter(parsed.typeFilter);
                          toast.success(`Applied preset: ${sf.filter_name}`);
                        } catch {
                          toast.error("Invalid preset format");
                        }
                      }}
                    >
                      <Bookmark className="h-3 w-3" /> {sf.filter_name}
                    </Button>
                  ))}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs"
                    onClick={async () => {
                      const name = `View (${stockFilter})`;
                      await productivityApi.saveFilter({
                        module_name: "inventory",
                        filter_name: name,
                        filter_json: JSON.stringify({ stockFilter, categoryFilter, typeFilter }),
                      });
                      toast.success(`Saved filter preset "${name}"`);
                      fetchAll();
                    }}
                  >
                    + Save View
                  </Button>
                </div>
              </div>
              <div className="flex flex-col md:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Search name, SKU, barcode, HSN/SAC..." className="pl-9" value={searchTerm} onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }} />
                </div>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="w-full md:w-36"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Items</SelectItem>
                    <SelectItem value="product">Products</SelectItem>
                    <SelectItem value="service">Services</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="w-full md:w-44"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={stockFilter} onValueChange={(v: any) => setStockFilter(v)}>
                  <SelectTrigger className="w-full md:w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Stock</SelectItem>
                    <SelectItem value="in_stock">In Stock</SelectItem>
                    <SelectItem value="low_stock">Low Stock</SelectItem>
                    <SelectItem value="out_of_stock">Out of Stock</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant={showArchived ? "secondary" : "outline"} onClick={() => setShowArchived(!showArchived)}>
                  {showArchived ? "Including Archived" : "Show Archived"}
                </Button>
              </div>

              {selectedProductIds.length > 0 && canEdit && (
                <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-primary/5 border text-xs">
                  <span className="font-semibold">{selectedProductIds.length} item(s) selected:</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={async () => {
                      await productivityApi.runBulkOps({ entity: "PRODUCT", operation: "ADJUST_PRICE_PCT", ids: selectedProductIds, value: 10 });
                      toast.success("Increased price by 10%");
                      setSelectedProductIds([]);
                      fetchAll();
                    }}
                  >
                    +10% Price
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={async () => {
                      await productivityApi.runBulkOps({ entity: "PRODUCT", operation: "SET_TAX_RATE", ids: selectedProductIds, value: 18 });
                      toast.success("Set GST to 18%");
                      setSelectedProductIds([]);
                      fetchAll();
                    }}
                  >
                    Set 18% GST
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-7 text-xs"
                    onClick={async () => {
                      await productivityApi.runBulkOps({ entity: "PRODUCT", operation: "ARCHIVE", ids: selectedProductIds });
                      toast.success("Bulk archived selected items");
                      setSelectedProductIds([]);
                      fetchAll();
                    }}
                  >
                    Archive Selected
                  </Button>
                </div>
              )}

              {loading ? (
                <TableSkeleton rows={5} />
              ) : sortedProducts.length === 0 ? (
                <div className="text-center py-10 text-muted-foreground">No items match your filters.</div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {canEdit && (
                            <TableHead className="w-8">
                              <input
                                type="checkbox"
                                checked={paginatedProducts.length > 0 && paginatedProducts.every((p) => selectedProductIds.includes(p.id))}
                                onChange={(e) =>
                                  setSelectedProductIds(e.target.checked ? paginatedProducts.map((p) => p.id) : [])
                                }
                              />
                            </TableHead>
                          )}
                          <TableHead><button type="button" className="inline-flex items-center gap-1" onClick={() => toggleSort("name")}>Item <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                          <TableHead>SKU / Barcode</TableHead>
                          <TableHead>HSN & Tax</TableHead>
                          <TableHead className="text-right"><button type="button" className="inline-flex items-center gap-1" onClick={() => toggleSort("price")}>Pricing <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                          <TableHead className="text-right"><button type="button" className="inline-flex items-center gap-1" onClick={() => toggleSort("stock")}>Stock / Unit <ArrowUpDown className="h-3.5 w-3.5" /></button></TableHead>
                          <TableHead>Status</TableHead>
                          {canEdit && <TableHead className="text-right">Actions</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paginatedProducts.map((p) => {
                          const isService = p.item_type === "service";
                          const isLow = !isService && p.stock_quantity > 0 && p.stock_quantity <= p.low_stock_threshold;
                          const isOut = !isService && p.stock_quantity <= 0;
                          return (
                            <TableRow key={p.id}>
                              {canEdit && (
                                <TableCell>
                                  <input
                                    type="checkbox"
                                    checked={selectedProductIds.includes(p.id)}
                                    onChange={(e) =>
                                      setSelectedProductIds((prev) =>
                                        e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                                      )
                                    }
                                  />
                                </TableCell>
                              )}
                              <TableCell>
                                <div className="flex items-center gap-2.5">
                                  {p.image_url && <img src={p.image_url} alt={p.name} className="w-9 h-9 rounded object-cover border shrink-0" />}
                                  <div>
                                    <div className="font-medium flex items-center gap-1.5">
                                      {p.name}
                                      {isService && <Badge variant="secondary" className="text-[10px]">Service</Badge>}
                                      {p.is_archived && <Badge variant="outline" className="text-[10px]">Archived</Badge>}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      {p.categories?.name || "Uncategorized"}{p.subcategory_name ? ` / ${p.subcategory_name}` : ""}
                                    </div>
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="font-mono text-xs mb-1">{p.sku}</div>
                                <BarcodeBadge value={p.barcode || `FK-${p.sku}`} />
                              </TableCell>
                              <TableCell className="text-xs">
                                <div>{p.hsn_sac_code ? `HSN/SAC: ${p.hsn_sac_code}` : "—"}</div>
                                <div className="text-muted-foreground">{p.tax_exempt ? "Tax Exempt" : `GST ${p.tax_rate ?? 5}%`}</div>
                              </TableCell>
                              <TableCell className="text-right text-xs">
                                <div className="font-semibold text-sm">{formatCurrency(p.selling_price)}</div>
                                {Number(p.wholesale_price || 0) > 0 && (
                                  <div className="text-muted-foreground">Wholesale: {formatCurrency(p.wholesale_price)}</div>
                                )}
                              </TableCell>
                              <TableCell className="text-right text-xs">
                                {isService ? (
                                  <span className="text-muted-foreground">Unlimited ({p.unit || "service"})</span>
                                ) : (
                                  <>
                                    <div className="font-semibold text-sm">{p.stock_quantity} {p.unit || "pcs"}</div>
                                    {Number(p.reserved_quantity || 0) > 0 && (
                                      <div className="text-amber-600">{p.reserved_quantity} reserved</div>
                                    )}
                                  </>
                                )}
                              </TableCell>
                              <TableCell>
                                {isService ? (
                                  <Badge>Active</Badge>
                                ) : isOut ? (
                                  <Badge variant="destructive">Out of Stock</Badge>
                                ) : isLow ? (
                                  <Badge variant="secondary">Low Stock</Badge>
                                ) : (
                                  <Badge>{p.availability_status || "available"}</Badge>
                                )}
                              </TableCell>
                              {canEdit && (
                                <TableCell className="text-right space-x-1">
                                  {!isService && (
                                    <Button size="icon" variant="ghost" title="Quick Restock" onClick={() => { setRestockTarget(p); setRestockAmount("10"); }}>
                                      <PackagePlus className="h-4 w-4 text-primary" />
                                    </Button>
                                  )}
                                  <Button size="icon" variant="ghost" title="Edit" onClick={() => handleEdit(p)}>
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    title={p.is_archived ? "Restore" : "Archive"}
                                    onClick={async () => {
                                      await inventoryApi.archiveProduct(p.id, !p.is_archived);
                                      toast.success(p.is_archived ? "Item restored" : "Item archived");
                                      fetchAll();
                                    }}
                                  >
                                    {p.is_archived ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                                  </Button>
                                  <Button size="icon" variant="ghost" title="Delete" className="text-destructive" onClick={() => setConfirmDeleteProduct(p)}>
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </TableCell>
                              )}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                    <span>Page {safePage} of {totalPages} ({sortedProducts.length} items)</span>
                    <div className="flex items-center gap-2">
                      <Select value={String(itemsPerPage)} onValueChange={(v) => { setItemsPerPage(Number(v)); setCurrentPage(1); }}>
                        <SelectTrigger className="w-20 h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="10">10</SelectItem>
                          <SelectItem value="20">20</SelectItem>
                          <SelectItem value="50">50</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button size="icon" variant="outline" className="h-8 w-8" disabled={safePage <= 1} onClick={() => setCurrentPage(safePage - 1)}><ChevronLeft className="h-4 w-4" /></Button>
                      <Button size="icon" variant="outline" className="h-8 w-8" disabled={safePage >= totalPages} onClick={() => setCurrentPage(safePage + 1)}><ChevronRight className="h-4 w-4" /></Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: STOCK MOVEMENTS */}
        <TabsContent value="movements" className="space-y-4">
          {canEdit && (
            <Card>
              <CardHeader><CardTitle className="text-base">Stock-In / Stock-Out / Damaged / Expired / Adjustment</CardTitle></CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await inventoryOpsApi.recordMovement({
                        product_id: mvForm.product_id,
                        warehouse_id: mvForm.warehouse_id || undefined,
                        movement_type: mvForm.movement_type,
                        quantity: Number(mvForm.quantity),
                        increase: mvForm.movement_type === "STOCK_IN",
                        reference_no: mvForm.reference_no || undefined,
                        notes: mvForm.notes || undefined,
                      });
                      toast.success("Stock movement logged");
                      setMvForm({ ...mvForm, reference_no: "", notes: "" });
                      fetchAll();
                    } catch (err: any) {
                      toast.error(err.message);
                    }
                  }}
                  className="grid grid-cols-1 md:grid-cols-6 gap-2"
                >
                  <Select value={mvForm.product_id} onValueChange={(v) => setMvForm({ ...mvForm, product_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Product *" /></SelectTrigger>
                    <SelectContent>{products.filter((p) => p.item_type !== "service").map((p) => <SelectItem key={p.id} value={p.id}>{p.name} ({p.stock_quantity})</SelectItem>)}</SelectContent>
                  </Select>
                  <Select value={mvForm.warehouse_id || "default"} onValueChange={(v) => setMvForm({ ...mvForm, warehouse_id: v === "default" ? "" : v })}>
                    <SelectTrigger><SelectValue placeholder="Warehouse" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="default">Main Warehouse</SelectItem>
                      {warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Select value={mvForm.movement_type} onValueChange={(v) => setMvForm({ ...mvForm, movement_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="STOCK_IN">Stock In (+)</SelectItem>
                      <SelectItem value="STOCK_OUT">Stock Out (-)</SelectItem>
                      <SelectItem value="DAMAGED">Damaged Write-Off (-)</SelectItem>
                      <SelectItem value="EXPIRED">Expired Write-Off (-)</SelectItem>
                      <SelectItem value="ADJUSTMENT">Adjustment (-)</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input type="number" min="1" required placeholder="Qty" value={mvForm.quantity} onChange={(e) => setMvForm({ ...mvForm, quantity: e.target.value })} />
                  <Input placeholder="Ref / Notes" value={mvForm.notes} onChange={(e) => setMvForm({ ...mvForm, notes: e.target.value })} />
                  <Button type="submit">Post Movement</Button>
                </form>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader><CardTitle className="text-base">Stock Movement History</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Date</TableHead><TableHead>Product</TableHead><TableHead>Warehouse</TableHead><TableHead>Type</TableHead><TableHead className="text-right">Delta</TableHead><TableHead className="text-right">Balance After</TableHead><TableHead>Notes</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {movements.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="text-xs">{String(m.created_at).slice(0, 19).replace("T", " ")}</TableCell>
                      <TableCell className="font-medium">{m.product_name}</TableCell>
                      <TableCell className="text-xs">{m.warehouse_name}</TableCell>
                      <TableCell><Badge variant="outline">{m.movement_type}</Badge></TableCell>
                      <TableCell className={`text-right font-semibold ${m.quantity_delta >= 0 ? "text-emerald-600" : "text-destructive"}`}>
                        {m.quantity_delta >= 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                      </TableCell>
                      <TableCell className="text-right">{m.balance_after}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{m.notes || m.reference_no || "—"}</TableCell>
                    </TableRow>
                  ))}
                  {movements.length === 0 && <TableRow><TableCell colSpan={7} className="text-center py-6 text-muted-foreground">No stock movements logged yet.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: WAREHOUSES */}
        <TabsContent value="warehouses" className="space-y-4">
          {canEdit && (
            <Card>
              <CardHeader><CardTitle className="text-base">Add Warehouse</CardTitle></CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await inventoryOpsApi.createWarehouse(whForm);
                      toast.success("Warehouse added");
                      setWhForm({ code: "", name: "", city: "", address: "" });
                      fetchAll();
                    } catch (err: any) { toast.error(err.message); }
                  }}
                  className="grid grid-cols-1 md:grid-cols-5 gap-2"
                >
                  <Input required placeholder="Code (e.g. WH-BLR)" value={whForm.code} onChange={(e) => setWhForm({ ...whForm, code: e.target.value.toUpperCase() })} />
                  <Input required placeholder="Warehouse Name" value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} />
                  <Input placeholder="City" value={whForm.city} onChange={(e) => setWhForm({ ...whForm, city: e.target.value })} />
                  <Input placeholder="Address" value={whForm.address} onChange={(e) => setWhForm({ ...whForm, address: e.target.value })} />
                  <Button type="submit">Add Warehouse</Button>
                </form>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader><CardTitle className="text-base">Warehouse-Wise Stock Allocation</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow><TableHead>Warehouse</TableHead><TableHead>Product</TableHead><TableHead>SKU</TableHead><TableHead className="text-right">Quantity</TableHead></TableRow></TableHeader>
                <TableBody>
                  {warehouseStock.map((ws) => (
                    <TableRow key={ws.id}>
                      <TableCell>{ws.warehouse_name}</TableCell>
                      <TableCell className="font-medium">{ws.product_name}</TableCell>
                      <TableCell className="font-mono text-xs">{ws.sku}</TableCell>
                      <TableCell className="text-right font-semibold">{ws.quantity}</TableCell>
                    </TableRow>
                  ))}
                  {warehouseStock.length === 0 && <TableRow><TableCell colSpan={4} className="text-center py-6 text-muted-foreground">Warehouse stock ledger updates automatically on GRNs and movements.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: BATCHES & EXPIRY */}
        <TabsContent value="batches" className="space-y-4">
          {canEdit && (
            <Card>
              <CardHeader><CardTitle className="text-base">Log New Batch Intake</CardTitle></CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await inventoryOpsApi.createBatch({
                        product_id: batchForm.product_id,
                        batch_number: batchForm.batch_number,
                        mfg_date: batchForm.mfg_date || undefined,
                        expiry_date: batchForm.expiry_date || undefined,
                        quantity: Number(batchForm.quantity),
                      });
                      toast.success("Batch added and stock updated");
                      setBatchForm({ product_id: "", warehouse_id: "", batch_number: "", mfg_date: "", expiry_date: "", quantity: "10" });
                      fetchAll();
                    } catch (err: any) { toast.error(err.message); }
                  }}
                  className="grid grid-cols-1 md:grid-cols-6 gap-2"
                >
                  <Select value={batchForm.product_id} onValueChange={(v) => setBatchForm({ ...batchForm, product_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Product *" /></SelectTrigger>
                    <SelectContent>{products.filter((p) => p.item_type !== "service").map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                  </Select>
                  <Input required placeholder="Batch # *" value={batchForm.batch_number} onChange={(e) => setBatchForm({ ...batchForm, batch_number: e.target.value })} />
                  <Input type="date" title="MFG Date" value={batchForm.mfg_date} onChange={(e) => setBatchForm({ ...batchForm, mfg_date: e.target.value })} />
                  <Input type="date" title="Expiry Date" value={batchForm.expiry_date} onChange={(e) => setBatchForm({ ...batchForm, expiry_date: e.target.value })} />
                  <Input type="number" min="1" required placeholder="Qty" value={batchForm.quantity} onChange={(e) => setBatchForm({ ...batchForm, quantity: e.target.value })} />
                  <Button type="submit">Add Batch</Button>
                </form>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-base">Stock Reservations</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  const res = await advancedInventoryApi.expireOverdueReservations();
                  toast.success(`Released ${res.expired_count} overdue reservation(s)`);
                  fetchAll();
                }}
              >
                Expire Overdue Reservations
              </Button>
            </CardHeader>
            <CardContent className="pt-2">
              <Table>
                <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Batch #</TableHead><TableHead>MFG</TableHead><TableHead>Expiry</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Damaged / Expired</TableHead></TableRow></TableHeader>
                <TableBody>
                  {batches.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-medium">{b.product_name}</TableCell>
                      <TableCell className="font-mono text-xs">{b.batch_number}</TableCell>
                      <TableCell className="text-xs">{b.mfg_date || "—"}</TableCell>
                      <TableCell className="text-xs">{b.expiry_date || "—"}</TableCell>
                      <TableCell className="text-right font-semibold">{b.quantity}</TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">{b.damaged_quantity || 0} / {b.expired_quantity || 0}</TableCell>
                    </TableRow>
                  ))}
                  {batches.length === 0 && <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">No batches tracked yet.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: RESERVATIONS */}
        <TabsContent value="reservations" className="space-y-4">
          {canEdit && (
            <Card>
              <CardHeader><CardTitle className="text-base">Reserve Stock for Open Orders</CardTitle></CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await inventoryOpsApi.reserveStock({
                        product_id: resForm.product_id,
                        quantity: Number(resForm.quantity),
                        reference_no: resForm.reference_no,
                        ttl_hours: Number(resForm.ttl_hours || 24),
                      });
                      toast.success("Stock reserved");
                      setResForm({ product_id: "", quantity: "1", reference_no: "", ttl_hours: "24" });
                      fetchAll();
                    } catch (err: any) { toast.error(err.message); }
                  }}
                  className="grid grid-cols-1 md:grid-cols-5 gap-2"
                >
                  <Select value={resForm.product_id} onValueChange={(v) => setResForm({ ...resForm, product_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Product *" /></SelectTrigger>
                    <SelectContent>{products.filter((p) => p.item_type !== "service").map((p) => <SelectItem key={p.id} value={p.id}>{p.name} (Avail: {p.available_quantity ?? p.stock_quantity})</SelectItem>)}</SelectContent>
                  </Select>
                  <Input type="number" min="1" required placeholder="Qty" value={resForm.quantity} onChange={(e) => setResForm({ ...resForm, quantity: e.target.value })} />
                  <Input required placeholder="Order / Quote Ref *" value={resForm.reference_no} onChange={(e) => setResForm({ ...resForm, reference_no: e.target.value })} />
                  <Input type="number" min="1" placeholder="TTL Hours" value={resForm.ttl_hours} onChange={(e) => setResForm({ ...resForm, ttl_hours: e.target.value })} />
                  <Button type="submit">Reserve Stock</Button>
                </form>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-base">Stock Reservations</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  const res = await advancedInventoryApi.expireOverdueReservations();
                  toast.success(`Released ${res.expired_count} overdue reservation(s)`);
                  fetchAll();
                }}
              >
                Expire Overdue Reservations
              </Button>
            </CardHeader>
            <CardContent className="pt-2">
              <Table>
                <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Ref #</TableHead><TableHead className="text-right">Qty</TableHead><TableHead>Status</TableHead><TableHead>Expires</TableHead>{canEdit && <TableHead className="text-right">Action</TableHead>}</TableRow></TableHeader>
                <TableBody>
                  {reservations.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.product_name}</TableCell>
                      <TableCell className="font-mono text-xs">{r.reference_no}</TableCell>
                      <TableCell className="text-right font-semibold">{r.quantity}</TableCell>
                      <TableCell><Badge variant={r.status === "ACTIVE" ? "default" : "outline"}>{r.status}</Badge></TableCell>
                      <TableCell className="text-xs">{String(r.expires_at).slice(0, 16).replace("T", " ")}</TableCell>
                      {canEdit && (
                        <TableCell className="text-right space-x-1">
                          {r.status === "ACTIVE" && (
                            <>
                              <Button size="sm" variant="outline" onClick={async () => { await inventoryOpsApi.updateReservation(r.id, "FULFILL"); toast.success("Reservation fulfilled"); fetchAll(); }}>Fulfill</Button>
                              <Button size="sm" variant="ghost" onClick={async () => { await inventoryOpsApi.updateReservation(r.id, "RELEASE"); toast.success("Reservation released"); fetchAll(); }}>Release</Button>
                            </>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                  {reservations.length === 0 && <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">No active reservations.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* P2 TAB: TRANSFERS & BINS */}
        <TabsContent value="transfers_bins" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Inter-Warehouse Stock Transfer</CardTitle></CardHeader>
              <CardContent>
                <form
                  className="space-y-3"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await advancedInventoryApi.createTransfer({
                        ...trfForm,
                        quantity: Number(trfForm.quantity),
                      });
                      toast.success("Stock transferred cleanly");
                      setTrfForm({ from_warehouse_id: "", to_warehouse_id: "", product_id: "", quantity: "1", notes: "" });
                      fetchAll();
                    } catch (err: any) { toast.error(err.message); }
                  }}
                >
                  <div className="grid grid-cols-2 gap-2">
                    <Select value={trfForm.from_warehouse_id} onValueChange={(v) => setTrfForm({ ...trfForm, from_warehouse_id: v })}>
                      <SelectTrigger><SelectValue placeholder="From Warehouse *" /></SelectTrigger>
                      <SelectContent>{warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}</SelectContent>
                    </Select>
                    <Select value={trfForm.to_warehouse_id} onValueChange={(v) => setTrfForm({ ...trfForm, to_warehouse_id: v })}>
                      <SelectTrigger><SelectValue placeholder="To Warehouse *" /></SelectTrigger>
                      <SelectContent>{warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Select value={trfForm.product_id} onValueChange={(v) => setTrfForm({ ...trfForm, product_id: v })}>
                      <SelectTrigger className="col-span-2"><SelectValue placeholder="Product *" /></SelectTrigger>
                      <SelectContent>{products.filter((p) => p.item_type !== "service").map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                    </Select>
                    <Input type="number" min="1" required placeholder="Qty" value={trfForm.quantity} onChange={(e) => setTrfForm({ ...trfForm, quantity: e.target.value })} />
                  </div>
                  <Input placeholder="Transfer notes" value={trfForm.notes} onChange={(e) => setTrfForm({ ...trfForm, notes: e.target.value })} />
                  <Button type="submit" disabled={!canEdit}>Transfer Stock</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Assign Warehouse Bin / Rack</CardTitle></CardHeader>
              <CardContent>
                <form
                  className="space-y-3"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await advancedInventoryApi.createBin({
                        ...binForm,
                        capacity_units: Number(binForm.capacity_units || 100),
                      });
                      toast.success("Warehouse bin created");
                      setBinForm({ warehouse_id: "", bin_code: "", aisle: "", rack: "", product_id: "", capacity_units: "100" });
                      fetchAll();
                    } catch (err: any) { toast.error(err.message); }
                  }}
                >
                  <div className="grid grid-cols-2 gap-2">
                    <Select value={binForm.warehouse_id} onValueChange={(v) => setBinForm({ ...binForm, warehouse_id: v })}>
                      <SelectTrigger><SelectValue placeholder="Warehouse *" /></SelectTrigger>
                      <SelectContent>{warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}</SelectContent>
                    </Select>
                    <Input required placeholder="Bin Code (e.g. A1-B04) *" value={binForm.bin_code} onChange={(e) => setBinForm({ ...binForm, bin_code: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Input placeholder="Aisle" value={binForm.aisle} onChange={(e) => setBinForm({ ...binForm, aisle: e.target.value })} />
                    <Input placeholder="Rack" value={binForm.rack} onChange={(e) => setBinForm({ ...binForm, rack: e.target.value })} />
                    <Input type="number" min="1" placeholder="Capacity" value={binForm.capacity_units} onChange={(e) => setBinForm({ ...binForm, capacity_units: e.target.value })} />
                  </div>
                  <Button type="submit" disabled={!canEdit}>Create Bin</Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Recent Stock Transfers</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Ref</TableHead><TableHead>Product</TableHead><TableHead>Route</TableHead><TableHead className="text-right">Qty</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {transfers.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-mono text-xs">{t.transfer_number}</TableCell>
                        <TableCell>{t.product_name}</TableCell>
                        <TableCell className="text-xs">{t.from_warehouse_name} → {t.to_warehouse_name}</TableCell>
                        <TableCell className="text-right font-semibold">{t.quantity}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Warehouse Bins & Locations</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Warehouse</TableHead><TableHead>Bin</TableHead><TableHead>Aisle / Rack</TableHead><TableHead className="text-right">Capacity</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {bins.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell>{b.warehouse_name}</TableCell>
                        <TableCell className="font-mono font-semibold text-xs">{b.bin_code}</TableCell>
                        <TableCell className="text-xs">{b.aisle || "—"} / {b.rack || "—"}</TableCell>
                        <TableCell className="text-right">{b.capacity_units}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* P2 TAB: STOCK AGEING & FIFO/WAC VALUATION */}
        <TabsContent value="ageing_valuation" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Stock Ageing Buckets</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Stock</TableHead><TableHead>Age</TableHead><TableHead>Bucket</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {ageingRows.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="font-medium">{a.name}</TableCell>
                        <TableCell>{a.stock_quantity}</TableCell>
                        <TableCell>{a.age_days}d</TableCell>
                        <TableCell><Badge variant={a.ageing_bucket === "90+ Days" ? "destructive" : "outline"}>{a.ageing_bucket}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">FIFO vs Weighted-Average Valuation</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Product</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">WAC Value</TableHead><TableHead className="text-right">FIFO Value</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {valMethods.map((v) => (
                      <TableRow key={v.product_id}>
                        <TableCell className="font-medium">{v.name}</TableCell>
                        <TableCell className="text-right">{v.stock_quantity}</TableCell>
                        <TableCell className="text-right">₹{Number(v.weighted_avg_valuation || 0).toFixed(2)}</TableCell>
                        <TableCell className="text-right font-semibold">₹{Number(v.fifo_valuation || 0).toFixed(2)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* P2 TAB: ADJUSTMENT APPROVALS */}
        <TabsContent value="adjustments" className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Submit Stock Adjustment Request (Approval Workflow)</CardTitle></CardHeader>
            <CardContent>
              <form
                className="grid grid-cols-1 md:grid-cols-5 gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await advancedInventoryApi.submitAdjustmentRequest({
                      ...adjForm,
                      warehouse_id: adjForm.warehouse_id || null,
                      quantity_delta: Number(adjForm.quantity_delta),
                    });
                    toast.success("Adjustment request submitted for approval");
                    setAdjForm({ product_id: "", warehouse_id: "", adjustment_type: "DAMAGED", quantity_delta: "-1", reason: "" });
                    fetchAll();
                  } catch (err: any) { toast.error(err.message); }
                }}
              >
                <Select value={adjForm.product_id} onValueChange={(v) => setAdjForm({ ...adjForm, product_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Product *" /></SelectTrigger>
                  <SelectContent>{products.filter((p) => p.item_type !== "service").map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={adjForm.adjustment_type} onValueChange={(v) => setAdjForm({ ...adjForm, adjustment_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DAMAGED">Damaged</SelectItem>
                    <SelectItem value="EXPIRED">Expired</SelectItem>
                    <SelectItem value="AUDIT_CORRECTION">Audit Correction</SelectItem>
                  </SelectContent>
                </Select>
                <Input type="number" required placeholder="Qty Delta (-2 / +5)" value={adjForm.quantity_delta} onChange={(e) => setAdjForm({ ...adjForm, quantity_delta: e.target.value })} />
                <Input required placeholder="Reason *" value={adjForm.reason} onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })} />
                <Button type="submit">Submit Request</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Type</TableHead><TableHead className="text-right">Delta</TableHead><TableHead>Reason</TableHead><TableHead>Status</TableHead>{canEdit && <TableHead className="text-right">Decide</TableHead>}</TableRow></TableHeader>
                <TableBody>
                  {adjRequests.map((req) => (
                    <TableRow key={req.id}>
                      <TableCell className="font-medium">{req.product_name}</TableCell>
                      <TableCell><Badge variant="outline">{req.adjustment_type}</Badge></TableCell>
                      <TableCell className="text-right font-semibold">{req.quantity_delta > 0 ? `+${req.quantity_delta}` : req.quantity_delta}</TableCell>
                      <TableCell>{req.reason}</TableCell>
                      <TableCell><Badge variant={req.status === "APPROVED" ? "default" : req.status === "REJECTED" ? "destructive" : "secondary"}>{req.status}</Badge></TableCell>
                      {canEdit && (
                        <TableCell className="text-right space-x-1">
                          {req.status === "PENDING" && (
                            <>
                              <Button size="sm" variant="outline" onClick={async () => { await advancedInventoryApi.decideAdjustmentRequest(req.id, "APPROVE"); toast.success("Approved & stock updated"); fetchAll(); }}>
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-600" /> Approve
                              </Button>
                              <Button size="sm" variant="ghost" onClick={async () => { await advancedInventoryApi.decideAdjustmentRequest(req.id, "REJECT"); toast.success("Rejected"); fetchAll(); }}>
                                <XCircle className="h-3.5 w-3.5 mr-1 text-destructive" /> Reject
                              </Button>
                            </>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 6: STOCK RECONCILIATION */}
        {canEdit && (
          <TabsContent value="reconcile">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Physical Stock Audit & Reconciliation</CardTitle>
                <Button
                  onClick={async () => {
                    const items = Object.entries(reconCounts)
                      .filter(([, val]) => val !== "")
                      .map(([product_id, val]) => ({ product_id, counted_quantity: Number(val) }));
                    if (items.length === 0) {
                      toast.error("Enter physical count for at least one SKU");
                      return;
                    }
                    try {
                      const res = await inventoryOpsApi.reconcileStock(items);
                      toast.success(`Reconciled ${res.reconciled_count} SKU(s)`);
                      setReconCounts({});
                      fetchAll();
                    } catch (err: any) { toast.error(err.message); }
                  }}
                >
                  Apply Reconciliation
                </Button>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>SKU</TableHead><TableHead className="text-right">System Qty</TableHead><TableHead className="text-right">Physical Count</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {products.filter((p) => p.item_type !== "service").map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.name}</TableCell>
                        <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                        <TableCell className="text-right">{p.stock_quantity}</TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            min="0"
                            className="w-28 ml-auto text-right"
                            placeholder={String(p.stock_quantity)}
                            value={reconCounts[p.id] ?? ""}
                            onChange={(e) => setReconCounts({ ...reconCounts, [p.id]: e.target.value })}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      {/* Add / Edit Product or Service Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={(o) => { setIsDialogOpen(o); if (!o) resetForm(); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingProduct ? "Edit Item" : "Add Product or Service"}</DialogTitle>
            <DialogDescription>Configure pricing, HSN/SAC, tax rates, units, variants, and opening stock.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Item Type</Label>
                <Select value={formData.item_type} onValueChange={(v) => setFormData({ ...formData, item_type: v, unit: v === "service" ? "service" : formData.unit })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="product">Physical Product</SelectItem>
                    <SelectItem value="service">Service (Non-stock)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Name *</Label>
                <Input required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>SKU *</Label>
                <Input required value={formData.sku} onChange={(e) => setFormData({ ...formData, sku: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <Select value={formData.category_id || "none"} onValueChange={(v) => setFormData({ ...formData, category_id: v === "none" ? "" : v, subcategory_id: "" })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Uncategorized</SelectItem>
                    {topCategories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Subcategory</Label>
                <Select value={formData.subcategory_id || "none"} onValueChange={(v) => setFormData({ ...formData, subcategory_id: v === "none" ? "" : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {subCategories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Unit of Measurement</Label>
                <Select value={formData.unit} onValueChange={(v) => setFormData({ ...formData, unit: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pcs">Pieces (pcs)</SelectItem>
                    <SelectItem value="kg">Kilogram (kg)</SelectItem>
                    <SelectItem value="litre">Litre (L)</SelectItem>
                    <SelectItem value="box">Box</SelectItem>
                    <SelectItem value="pack">Pack</SelectItem>
                    <SelectItem value="hr">Hour (hr)</SelectItem>
                    <SelectItem value="service">Service</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>HSN / SAC Code</Label>
                <Input placeholder="85183000" value={formData.hsn_sac_code} onChange={(e) => setFormData({ ...formData, hsn_sac_code: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Barcode</Label>
                <Input placeholder="Auto from SKU" value={formData.barcode} onChange={(e) => setFormData({ ...formData, barcode: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Availability Status</Label>
                <Select value={formData.availability_status} onValueChange={(v) => setFormData({ ...formData, availability_status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="available">Available</SelectItem>
                    <SelectItem value="out_of_stock">Out of Stock</SelectItem>
                    <SelectItem value="discontinued">Discontinued</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Purchase / Cost Price (₹)</Label>
                <Input type="number" step="0.01" min="0" value={formData.cost_price} onChange={(e) => setFormData({ ...formData, cost_price: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Retail Selling Price (₹) *</Label>
                <Input required type="number" step="0.01" min="0.01" value={formData.selling_price} onChange={(e) => setFormData({ ...formData, selling_price: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Wholesale Price (₹)</Label>
                <Input type="number" step="0.01" min="0" value={formData.wholesale_price} onChange={(e) => setFormData({ ...formData, wholesale_price: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>GST Tax Rate (%)</Label>
                <Select disabled={formData.tax_exempt} value={formData.tax_rate} onValueChange={(v) => setFormData({ ...formData, tax_rate: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">0%</SelectItem>
                    <SelectItem value="5">5%</SelectItem>
                    <SelectItem value="12">12%</SelectItem>
                    <SelectItem value="18">18%</SelectItem>
                    <SelectItem value="28">28%</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {formData.item_type !== "service" && (
                <>
                  <div className="space-y-1">
                    <Label>{editingProduct ? "Stock Quantity" : "Opening Stock"}</Label>
                    <Input type="number" min="0" value={formData.stock_quantity} onChange={(e) => setFormData({ ...formData, stock_quantity: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label>Low Stock Alert</Label>
                    <Input type="number" min="0" value={formData.low_stock_threshold} onChange={(e) => setFormData({ ...formData, low_stock_threshold: e.target.value })} />
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-4">
              <label className="text-xs flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={formData.tax_exempt} onChange={(e) => setFormData({ ...formData, tax_exempt: e.target.checked })} />
                Tax Exempt Item
              </label>
              <div className="flex items-center gap-2 flex-1">
                <Label className="text-xs whitespace-nowrap">Product Image</Label>
                <Input type="file" accept="image/*" onChange={handleImageUpload} />
              </div>
            </div>

            <Input placeholder="Variants JSON or description (e.g. Size: M, L | Color: Black)" value={formData.variants_json} onChange={(e) => setFormData({ ...formData, variants_json: e.target.value })} />
            <Input placeholder="Description" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} />

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
              <Button type="submit">{editingProduct ? "Save Changes" : "Create Item"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk CSV Import Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bulk Product CSV Import</DialogTitle>
            <DialogDescription>Paste CSV lines: name,sku,selling_price,cost_price,stock_quantity,unit,hsn_sac_code,tax_rate</DialogDescription>
          </DialogHeader>
          <textarea
            className="w-full h-40 p-2.5 text-xs font-mono border rounded-md bg-background"
            placeholder={"USB-C Hub,ACC-101,1499,850,25,pcs,8471,18\nInstallation Service,SRV-01,500,0,0,service,9987,18"}
            value={importText}
            onChange={(e) => { setImportText(e.target.value); setImportValidation(null); }}
          />
          {importValidation && (
            <div className="p-2.5 rounded border text-xs space-y-1 bg-muted/40">
              <div className="font-semibold">
                Validation Report: {importValidation.valid_count} valid, {importValidation.error_count} error(s)
              </div>
              {importValidation.error_rows?.map((er: any) => (
                <div key={er.row} className="text-destructive">
                  Row {er.row}: {(er.errors || []).join("; ")}
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setImportOpen(false)}>Cancel</Button>
            <Button
              type="button"
              variant="secondary"
              onClick={async () => {
                const rep = await productivityApi.validateImport("PRODUCT", importText);
                setImportValidation(rep);
              }}
            >
              Validate CSV First
            </Button>
            <Button onClick={handleBulkImport}>Import Rows</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Quick Restock */}
      <Dialog open={!!restockTarget} onOpenChange={(o) => !o && setRestockTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Quick Restock — {restockTarget?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input type="number" min="1" value={restockAmount} onChange={(e) => setRestockAmount(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRestockTarget(null)}>Cancel</Button>
              <Button onClick={async () => {
                await inventoryApi.restockProduct(restockTarget.id, Number(restockAmount));
                toast.success("Stock updated");
                setRestockTarget(null);
                fetchAll();
              }}>Restock</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmDeleteProduct}
        onOpenChange={(o) => !o && setConfirmDeleteProduct(null)}
        title="Delete Item?"
        description={`Permanently delete ${confirmDeleteProduct?.name}? Historical movements will also be removed.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!confirmDeleteProduct) return;
          await inventoryApi.deleteProduct(confirmDeleteProduct.id);
          toast.success("Deleted");
          setConfirmDeleteProduct(null);
          fetchAll();
        }}
      />

      <ConfirmDialog
        open={!!confirmDeleteCategory}
        onOpenChange={(o) => !o && setConfirmDeleteCategory(null)}
        title="Delete Category?"
        description={`Delete category "${confirmDeleteCategory?.name}"?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!confirmDeleteCategory) return;
          await inventoryApi.deleteCategory(confirmDeleteCategory.id);
          toast.success("Category deleted");
          setConfirmDeleteCategory(null);
          fetchAll();
        }}
      />
    </div>
  );
};

export default Inventory;
