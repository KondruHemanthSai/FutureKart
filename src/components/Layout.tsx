import { ReactNode, useEffect, useMemo, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  Receipt,
  Brain,
  Settings,
  LogOut,
  Moon,
  Sun,
  ShoppingBag,
  Menu,
  X,
  Users,
  Truck,
  ShoppingCart,
  FileCheck2,
  FileSpreadsheet,
  Wallet,
  Route,
  BarChart3,
  Landmark,
  Activity,
  Search,
  Bell,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Warehouse,
  ArrowLeftRight,
  ClipboardCheck,
  UserCheck,
  AlertTriangle,
  ReceiptText,
  ShieldCheck,
  Building2,
  Keyboard,
} from "lucide-react";
import { authApi, businessApi, getStoredSession, hasPermission, notificationsApi } from "@/lib/api";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { useTheme } from "next-themes";
import Chatbot from "./Chatbot";
import { GlobalCommandPalette } from "./GlobalCommandPalette";
import { LOCALES, useLocale, LocaleCode } from "@/lib/i18n";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface LayoutProps {
  children: ReactNode;
}

interface NavItem {
  to: string;
  icon: any;
  label: string;
  perm: string;
  altPerm?: string;
}

interface NavGroup {
  id: string;
  title: string;
  items: NavItem[];
}

const COMPACT_KEY = "fk_sidebar_compact";

const Layout = ({ children }: LayoutProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, setTheme } = useTheme();
  const { locale, setLocale, t } = useLocale();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [compact, setCompact] = useState<boolean>(() => localStorage.getItem(COMPACT_KEY) === "1");
  const [openSearch, setOpenSearch] = useState(false);
  const [openShortcuts, setOpenShortcuts] = useState(false);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [companyName, setCompanyName] = useState<string>("FutureKart");
  const [branches, setBranches] = useState<any[]>([]);
  const [activeBranchId, setActiveBranchId] = useState<string>(getStoredSession()?.user?.branch_id || "all");
  const currentUser = getStoredSession()?.user;

  const navGroups: NavGroup[] = useMemo(
    () =>
      [
        {
          id: "overview",
          title: "Overview",
          items: [{ to: "/", icon: LayoutDashboard, label: t("nav.dashboard", "Dashboard"), perm: "dashboard:view" }],
        },
        {
          id: "sales",
          title: "Sales",
          items: [
            { to: "/billing", icon: Receipt, label: t("nav.billing", "Billing / POS"), perm: "billing:view" },
            { to: "/quotations", icon: FileCheck2, label: t("nav.quotations", "Quotations"), perm: "orders:view" },
            { to: "/orders", icon: ShoppingBag, label: t("nav.orders", "Orders"), perm: "orders:view" },
            { to: "/invoices", icon: FileSpreadsheet, label: t("nav.invoices", "Invoices"), perm: "billing:view" },
            { to: "/customers", icon: Users, label: t("nav.customers", "Customers"), perm: "customers:view" },
          ],
        },
        {
          id: "purchases",
          title: "Purchases",
          items: [
            { to: "/purchases", icon: ShoppingCart, label: t("nav.purchases", "Purchase Orders"), perm: "suppliers:view" },
            { to: "/suppliers", icon: Truck, label: t("nav.suppliers", "Suppliers"), perm: "suppliers:view" },
          ],
        },
        {
          id: "inventory",
          title: "Inventory",
          items: [
            { to: "/inventory", icon: Package, label: "Products", perm: "inventory:view" },
            { to: "/inventory/warehouses", icon: Warehouse, label: "Warehouses", perm: "inventory:view" },
            { to: "/inventory/movements", icon: ArrowLeftRight, label: "Stock Movements", perm: "inventory:view" },
            { to: "/inventory/transfers", icon: Truck, label: "Stock Transfers", perm: "inventory:view" },
            { to: "/inventory/adjustments", icon: ClipboardCheck, label: "Inventory Adjustments", perm: "inventory:view" },
          ],
        },
        {
          id: "logistics",
          title: "Logistics",
          items: [
            { to: "/logistics", icon: Package, label: "Shipments", perm: "logistics:manage", altPerm: "logistics:driver" },
            { to: "/logistics/drivers", icon: UserCheck, label: "Drivers", perm: "logistics:manage" },
            { to: "/logistics/vehicles", icon: Truck, label: "Vehicles", perm: "logistics:manage" },
            { to: "/logistics/routes", icon: Route, label: "Route Planning", perm: "logistics:manage" },
            { to: "/logistics/exceptions", icon: AlertTriangle, label: "Delivery Exceptions", perm: "logistics:manage" },
          ],
        },
        {
          id: "finance",
          title: "Finance",
          items: [
            { to: "/payments", icon: Wallet, label: t("nav.payments", "Payments"), perm: "billing:view" },
            { to: "/accounting", icon: Landmark, label: t("nav.accounting", "Accounting"), perm: "billing:view" },
            { to: "/accounting/expenses", icon: ReceiptText, label: "Expenses", perm: "billing:view" },
            { to: "/accounting/tax", icon: ShieldCheck, label: "Tax Management", perm: "billing:view" },
          ],
        },
        {
          id: "insights",
          title: "Insights",
          items: [
            { to: "/reports", icon: BarChart3, label: t("nav.reports", "Reports"), perm: "analytics:view" },
            { to: "/analytics", icon: Brain, label: t("nav.analytics", "AI & Analytics"), perm: "analytics:view" },
          ],
        },
        {
          id: "administration",
          title: "Administration",
          items: [
            {
              to: "/notifications",
              icon: Bell,
              label: unreadNotifs > 0 ? `${t("nav.notifications", "Notifications")} (${unreadNotifs})` : t("nav.notifications", "Notifications"),
              perm: "dashboard:view",
            },
            { to: "/activity", icon: Activity, label: "Activity & Workflows", perm: "dashboard:view" },
            { to: "/settings", icon: Settings, label: t("nav.settings", "Settings"), perm: "dashboard:view" },
          ],
        },
      ]
        .map((grp) => ({
          ...grp,
          items: grp.items.filter((item) => hasPermission(item.perm) || (item.altPerm && hasPermission(item.altPerm))),
        }))
        .filter((grp) => grp.items.length > 0),
    [t, unreadNotifs]
  );

  const activeInfo = useMemo(() => {
    for (const grp of navGroups) {
      const hit = grp.items.find((i) => (i.to === "/" ? location.pathname === "/" : location.pathname === i.to));
      if (hit) return { groupId: grp.id, groupTitle: grp.title, pageLabel: hit.label };
    }
    return { groupId: "overview", groupTitle: "Workspace", pageLabel: "FutureKart" };
  }, [location.pathname, navGroups]);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    overview: true,
    sales: true,
    purchases: false,
    inventory: false,
    logistics: false,
    finance: false,
    insights: false,
    administration: false,
  });

  useEffect(() => {
    setOpenGroups((prev) => ({ ...prev, [activeInfo.groupId]: true }));
  }, [activeInfo.groupId]);

  useEffect(() => {
    notificationsApi.list().then((res) => setUnreadNotifs(res.unread_count || 0)).catch(() => {});
    businessApi
      .getSettings()
      .then((b) => {
        if (b?.company_name) setCompanyName(b.company_name);
      })
      .catch(() => {});
    businessApi
      .getBranches()
      .then((list) => setBranches(list || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const toggleCompact = () => {
    const next = !compact;
    setCompact(next);
    localStorage.setItem(COMPACT_KEY, next ? "1" : "0");
  };

  const handleLogout = async () => {
    await authApi.signOut();
    toast.success("Signed out");
    navigate("/auth");
  };

  const activeBranchName =
    activeBranchId === "all"
      ? "All Branches"
      : branches.find((b) => b.id === activeBranchId)?.name || "Branch";

  const SidebarInner = ({ isMobile = false }: { isMobile?: boolean }) => {
    const showLabels = isMobile || !compact;
    return (
      <div className="flex h-full flex-col">
        {/* Brand Header */}
        <div className={cn("flex h-14 items-center border-b border-sidebar-border px-3", showLabels ? "justify-between" : "justify-center")}>
          <NavLink to="/" className="flex items-center gap-2.5 min-w-0" onClick={() => setMobileMenuOpen(false)}>
            <div className="h-8 w-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm shrink-0 overflow-hidden">
              <img
                src="/logo.png"
                alt="FutureKart"
                className="w-full h-full object-contain"
                onError={(e) => {
                  const target = e.target as HTMLImageElement;
                  if (target.parentElement) {
                    target.style.display = "none";
                    target.parentElement.innerHTML = '<span class="text-sm font-bold text-primary-foreground">FK</span>';
                  }
                }}
              />
            </div>
            {showLabels && (
              <div className="min-w-0">
                <p className="text-sm font-semibold text-sidebar-foreground truncate leading-tight">{companyName}</p>
                <p className="text-[11px] text-muted-foreground truncate">Commercial ERP</p>
              </div>
            )}
          </NavLink>
          {!isMobile && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
              onClick={toggleCompact}
              title={compact ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
            >
              {compact ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </Button>
          )}
        </div>

        {/* Grouped Collapsible Navigation */}
        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-2" aria-label="Primary Navigation">
          {navGroups.map((group) => {
            const isOpen = openGroups[group.id] ?? false;
            return (
              <div key={group.id} className="space-y-0.5">
                {showLabels ? (
                  <button
                    type="button"
                    onClick={() => setOpenGroups((p) => ({ ...p, [group.id]: !p[group.id] }))}
                    className="flex w-full items-center justify-between px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <span>{group.title}</span>
                    {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                  </button>
                ) : (
                  <div className="my-1.5 border-t border-sidebar-border/70" />
                )}

                {(isOpen || !showLabels) && (
                  <div className="space-y-0.5">
                    {group.items.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end
                        onClick={() => setMobileMenuOpen(false)}
                        title={!showLabels ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            "flex items-center gap-2.5 rounded-md text-[13px] font-medium transition-colors",
                            showLabels ? "px-2.5 py-1.5" : "justify-center p-2",
                            isActive
                              ? "bg-sidebar-accent text-sidebar-accent-foreground"
                              : "text-sidebar-foreground/80 hover:bg-muted hover:text-foreground"
                          )
                        }
                      >
                        <item.icon className="h-4 w-4 shrink-0" />
                        {showLabels && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Compact Sidebar Footer */}
        <div className="border-t border-sidebar-border p-2 space-y-1">
          {showLabels && currentUser && (
            <div className="px-2 py-1.5 rounded-md bg-muted/50 border border-border/60">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-xs font-medium truncate">{currentUser.full_name || "Admin"}</p>
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                  {currentUser.role || "ADMIN"}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground truncate">{currentUser.email}</p>
            </div>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            title="Sign out"
            className={cn(
              "w-full h-8 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10",
              showLabels ? "justify-start gap-2 px-2.5" : "justify-center px-0"
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {showLabels && <span>{t("nav.logout", "Sign out")}</span>}
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen w-full bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3 focus:py-1.5 focus:rounded-md focus:bg-primary focus:text-primary-foreground text-xs"
      >
        Skip to content
      </a>

      {/* Desktop Fixed Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex fixed left-0 top-0 h-screen bg-sidebar border-r border-sidebar-border flex-col z-40 transition-all duration-150",
          compact ? "w-16" : "w-60"
        )}
      >
        <SidebarInner />
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] h-full bg-sidebar border-r border-sidebar-border flex flex-col z-10">
            <div className="flex justify-end p-2 border-b lg:hidden">
              <Button variant="ghost" size="icon" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <SidebarInner isMobile />
          </aside>
        </div>
      )}

      {/* Workspace Area */}
      <div className={cn("flex-1 flex flex-col min-w-0 transition-all duration-150", compact ? "lg:ml-16" : "lg:ml-60")}>
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 h-14 border-b bg-card/95 backdrop-blur px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden h-8 w-8 shrink-0"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </Button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground truncate">
              <span>{activeInfo.groupTitle}</span>
              <ChevronRight className="h-3.5 w-3.5 opacity-50" />
              <span className="font-medium text-foreground truncate">{activeInfo.pageLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Search Trigger */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-2 text-xs text-muted-foreground px-2.5 bg-background"
              onClick={() => setOpenSearch(true)}
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Search...</span>
              <kbd className="hidden md:inline rounded border bg-muted px-1.5 py-0.5 text-[10px] font-mono">Ctrl+K</kbd>
            </Button>

            {/* External Portals Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="h-8 text-xs gap-1.5 hidden sm:inline-flex">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Portals
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Separate Portals</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/driver")}>Delivery Driver Portal (/driver)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/portal")}>Customer Portal (/portal)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/track")}>Public Shipment Tracker (/track)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Notifications Bell */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 relative"
              aria-label="Notifications"
              onClick={() => navigate("/notifications")}
            >
              <Bell className="h-4 w-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-semibold flex items-center justify-center">
                  {unreadNotifs > 99 ? "99+" : unreadNotifs}
                </span>
              )}
            </Button>

            {/* Organization & Preferences Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-xs">
                  <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="hidden md:inline max-w-[120px] truncate">{activeBranchName}</span>
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>{companyName}</DropdownMenuLabel>
                {branches.length > 0 && (
                  <>
                    <DropdownMenuItem onClick={() => setActiveBranchId("all")}>
                      {activeBranchId === "all" ? "✓ " : ""}All Branches
                    </DropdownMenuItem>
                    {branches.map((b) => (
                      <DropdownMenuItem key={b.id} onClick={() => setActiveBranchId(b.id)}>
                        {activeBranchId === b.id ? "✓ " : ""}
                        {b.name} ({b.code})
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuLabel>Preferences</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
                  {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  {theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setOpenShortcuts(true)}>
                  <Keyboard className="h-3.5 w-3.5" />
                  Keyboard Shortcuts (?)
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Language</DropdownMenuLabel>
                {LOCALES.map((loc) => (
                  <DropdownMenuItem key={loc.code} onClick={() => setLocale(loc.code as LocaleCode)}>
                    {locale === loc.code ? "✓ " : ""}
                    {loc.label}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/settings")}>
                  <Settings className="h-3.5 w-3.5" /> Workspace Settings
                </DropdownMenuItem>
                <DropdownMenuItem className="text-destructive" onClick={handleLogout}>
                  <LogOut className="h-3.5 w-3.5" /> Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Main Content */}
        <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
      </div>

      <Chatbot />

      <GlobalCommandPalette
        openSearch={openSearch}
        setOpenSearch={setOpenSearch}
        openShortcuts={openShortcuts}
        setOpenShortcuts={setOpenShortcuts}
      />
    </div>
  );
};

export default Layout;
