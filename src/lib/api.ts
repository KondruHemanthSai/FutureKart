// Pure REST API client for FutureKart Spring Boot Microservices (via API Gateway)

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8081";
const AUTH_STORAGE_KEY = "futurekart_auth_session";

export const DEMO_CREDENTIALS = import.meta.env.DEV ? {
  email: "demo@futurekart.com",
  password: "Demo@1234",
} : { email: "", password: "" };

export interface AuthUser {
  id: string;
  tenant_id?: string;
  email: string;
  full_name: string;
  role?: string;
  branch_id?: string;
  is_active?: boolean;
  email_verified?: boolean;
  permissions?: string[];
  last_login_at?: string;
  created_at?: string;
}

export interface AuthSession {
  token: string;
  refresh_token?: string;
  expires_in?: number;
  verification_required?: boolean;
  dev_verification_token?: string;
  user: AuthUser;
}

export interface PredictionResponse {
  product_id?: string;
  product_name?: string;
  product_sku?: string;
  category: string;
  pred_next_week_units: number;
  current_stock: number;
  decision: "restock" | "ok" | "overstock";
  reorder_qty: number;
  safety_stock_estimate: number;
  forecast_source?: "ml_sales_history" | "threshold_cold_start" | "fallback";
  weekly_sales_lags?: number[];
}

type AuthListener = (session: AuthSession | null) => void;
const authListeners = new Set<AuthListener>();

export function getStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function setStoredSession(session: AuthSession | null) {
  if (session) {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  } else {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  }
  authListeners.forEach((cb) => cb(session));
}

export function onAuthChange(cb: AuthListener): () => void {
  authListeners.add(cb);
  return () => authListeners.delete(cb);
}

export function hasPermission(permission: string): boolean {
  const user = getStoredSession()?.user;
  if (!user) return false;
  const role = user.role?.trim().toUpperCase();
  if (!role) return false;
  if (role === "ADMIN") return true;
  if (!["MANAGER", "ACCOUNTANT", "WAREHOUSE_STAFF", "DRIVER"].includes(role)) return false;
  const perms = user.permissions || [];
  return perms.includes(permission);
}

let refreshPromise: Promise<AuthSession | null> | null = null;

async function refreshAccessToken(): Promise<AuthSession | null> {
  const current = getStoredSession();
  if (!current?.refresh_token) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: current.refresh_token }),
        });
        if (!res.ok) {
          setStoredSession(null);
          return null;
        }
        const nextSession = (await res.json()) as AuthSession;
        setStoredSession(nextSession);
        return nextSession;
      } catch {
        setStoredSession(null);
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

const PUBLIC_AUTH_PATHS = [
  "/api/auth/signin",
  "/api/auth/signup",
  "/api/auth/refresh",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/verify-email",
];

async function apiRequest<T>(path: string, options: RequestInit = {}, retried = false): Promise<T> {
  const session = getStoredSession();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };

  if (session?.token) {
    headers["Authorization"] = `Bearer ${session.token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const isPublicAuth = PUBLIC_AUTH_PATHS.some((p) => path.startsWith(p));
  if (response.status === 401 && !isPublicAuth) {
    if (!retried && session?.refresh_token) {
      const refreshed = await refreshAccessToken();
      if (refreshed?.token) {
        return apiRequest<T>(path, options, true);
      }
    }
    setStoredSession(null);
    throw new Error("Session expired. Please sign in again.");
  }

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
    throw new Error(errBody.error || errBody.message || `Request failed (${response.status})`);
  }

  return response.json() as Promise<T>;
}

async function apiTextRequest(path: string, options: RequestInit = {}, retried = false): Promise<string> {
  const session = getStoredSession();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (session?.token) {
    headers["Authorization"] = `Bearer ${session.token}`;
  }
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  if (response.status === 401 && !retried && session?.refresh_token) {
    const refreshed = await refreshAccessToken();
    if (refreshed?.token) return apiTextRequest(path, options, true);
  }
  if (!response.ok) {
    throw new Error(`Export failed (${response.status})`);
  }
  return response.text();
}

// ==========================================================
// AUTH, SESSIONS, PROFILE & RBAC
// ==========================================================
export const authApi = {
  async signIn(email: string, password: string): Promise<AuthSession> {
    const session = await apiRequest<AuthSession>("/api/auth/signin", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setStoredSession(session);
    return session;
  },

  async signUp(email: string, password: string, fullName: string, businessName?: string): Promise<AuthSession> {
    const session = await apiRequest<AuthSession>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email, password, full_name: fullName, business_name: businessName }),
    });
    setStoredSession(session);
    return session;
  },

  async me(): Promise<{ user: AuthUser }> {
    const res = await apiRequest<{ user: AuthUser }>("/api/auth/me");
    const cur = getStoredSession();
    if (cur) {
      setStoredSession({ ...cur, user: res.user });
    }
    return res;
  },

  async signOut(revokeAll = false) {
    const cur = getStoredSession();
    try {
      if (cur?.token) {
        await fetch(`${API_BASE_URL}/api/auth/logout?all=${revokeAll}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${cur.token}`,
          },
          body: JSON.stringify({ refresh_token: cur.refresh_token || null }),
        });
      }
    } catch {
      // Clear local session regardless of network reachability
    } finally {
      setStoredSession(null);
    }
  },

  getSessions() {
    return apiRequest<Array<{ id: string; user_agent: string; created_at: string; expires_at: string }>>(
      "/api/auth/sessions"
    );
  },

  revokeSession(id: string) {
    return apiRequest<{ message: string }>(`/api/auth/sessions/${id}`, { method: "DELETE" });
  },

  requestEmailVerification() {
    return apiRequest<{ message: string; dev_verification_token?: string; email_verified?: boolean }>(
      "/api/auth/verify-email/request",
      { method: "POST" }
    );
  },

  async verifyEmail(token: string) {
    const res = await apiRequest<{ message: string; user: AuthUser }>("/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    const cur = getStoredSession();
    if (cur) setStoredSession({ ...cur, user: res.user });
    return res;
  },

  forgotPassword(email: string) {
    return apiRequest<{ message: string; dev_reset_token?: string }>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  },

  resetPassword(token: string, new_password: string) {
    return apiRequest<{ message: string }>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, new_password }),
    });
  },

  changePassword(current_password: string, new_password: string) {
    return apiRequest<{ message: string }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ current_password, new_password }),
    });
  },

  getProfile(): Promise<{ id: string; full_name: string; business_name: string; email: string }> {
    return apiRequest("/api/profiles/me");
  },

  updateProfile(data: { full_name: string; business_name?: string }) {
    return apiRequest("/api/profiles/me", {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
};

export const businessApi = {
  getBusiness() {
    return apiRequest<any>("/api/business");
  },
  updateBusiness(payload: Record<string, any>) {
    return apiRequest<any>("/api/business", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  getBranches() {
    return apiRequest<any[]>("/api/branches");
  },
  createBranch(payload: Record<string, any>) {
    return apiRequest<any>("/api/branches", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateBranch(id: string, payload: Record<string, any>) {
    return apiRequest<any>(`/api/branches/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  toggleBranchStatus(id: string, is_active: boolean) {
    return apiRequest<any>(`/api/branches/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active }),
    });
  },
};

export const teamApi = {
  inviteCustomer(customerId: string) {
    return apiRequest<{ account_id: string; email: string; invitation_token: string }>("/api/users/customer-invitations", {
      method: "POST", body: JSON.stringify({ customer_id: customerId }),
    });
  },
  getUsers() {
    return apiRequest<any[]>("/api/users");
  },
  createUser(payload: {
    email: string;
    password?: string;
    full_name: string;
    role: string;
    branch_id?: string | null;
    invite?: boolean;
  }) {
    return apiRequest<any>("/api/users", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateUser(id: string, payload: { full_name: string; role: string; branch_id?: string | null }) {
    return apiRequest<any>(`/api/users/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  toggleStatus(id: string, is_active: boolean) {
    return apiRequest<any>(`/api/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active }),
    });
  },
  assignBranches(id: string, assignments: Array<{ branch_id: string; branch_role: string }>) {
    return apiRequest<any[]>(`/api/users/${id}/branches`, {
      method: "PUT",
      body: JSON.stringify(assignments),
    });
  },
};

// ==========================================================
// CUSTOMERS & SUPPLIERS
// ==========================================================
export const customersApi = {
  list(params?: { search?: string; type?: string; archived?: boolean }) {
    const sp = new URLSearchParams();
    if (params?.search) sp.set("search", params.search);
    if (params?.type) sp.set("type", params.type);
    if (params?.archived !== undefined) sp.set("archived", String(params.archived));
    const qs = sp.toString();
    return apiRequest<any[]>(`/api/customers${qs ? `?${qs}` : ""}`);
  },
  checkDuplicate(params: { email?: string; phone?: string; gstin?: string; excludeId?: string }) {
    const sp = new URLSearchParams();
    if (params.email) sp.set("email", params.email);
    if (params.phone) sp.set("phone", params.phone);
    if (params.gstin) sp.set("gstin", params.gstin);
    if (params.excludeId) sp.set("excludeId", params.excludeId);
    return apiRequest<{ duplicate: boolean; matches: any[] }>(`/api/customers/check-duplicate?${sp.toString()}`);
  },
  getOne(id: string) {
    return apiRequest<{ customer: any; transactions: any[]; credit_available: number }>(`/api/customers/${id}`);
  },
  create(payload: Record<string, any>) {
    return apiRequest<any>("/api/customers", { method: "POST", body: JSON.stringify(payload) });
  },
  update(id: string, payload: Record<string, any>) {
    return apiRequest<any>(`/api/customers/${id}`, { method: "PUT", body: JSON.stringify(payload) });
  },
  archive(id: string, is_archived: boolean) {
    return apiRequest<any>(`/api/customers/${id}/archive`, {
      method: "PATCH",
      body: JSON.stringify({ is_archived }),
    });
  },
  addTransaction(
    id: string,
    payload: { tx_type: string; amount: number; reference_no?: string; payment_mode?: string; notes?: string }
  ) {
    return apiRequest<any>(`/api/customers/${id}/transactions`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

export const suppliersApi = {
  list(params?: { search?: string; archived?: boolean }) {
    const sp = new URLSearchParams();
    if (params?.search) sp.set("search", params.search);
    if (params?.archived !== undefined) sp.set("archived", String(params.archived));
    const qs = sp.toString();
    return apiRequest<any[]>(`/api/suppliers${qs ? `?${qs}` : ""}`);
  },
  getLedger(id: string) {
    return apiRequest<{
      supplier: any;
      summary: { total_purchased: number; total_paid: number; closing_balance: number };
      purchases: any[];
      payments: any[];
      ledger: any[];
    }>(`/api/suppliers/${id}/ledger`);
  },
  create(payload: Record<string, any>) {
    return apiRequest<any>("/api/suppliers", { method: "POST", body: JSON.stringify(payload) });
  },
  update(id: string, payload: Record<string, any>) {
    return apiRequest<any>(`/api/suppliers/${id}`, { method: "PUT", body: JSON.stringify(payload) });
  },
  archive(id: string, is_archived: boolean) {
    return apiRequest<any>(`/api/suppliers/${id}/archive`, {
      method: "PATCH",
      body: JSON.stringify({ is_archived }),
    });
  },
  addTransaction(
    id: string,
    payload: { tx_type: string; amount: number; reference_no?: string; payment_mode?: string; notes?: string }
  ) {
    return apiRequest<any>(`/api/suppliers/${id}/transactions`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

// ==========================================================
// INVENTORY SERVICE
// ==========================================================
export const inventoryApi = {
  getCategories() {
    return apiRequest<any[]>("/api/categories");
  },
  createCategory(payload: { name: string; description?: string | null; parent_id?: string | null }) {
    return apiRequest<any>("/api/categories", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  deleteCategory(id: string) {
    return apiRequest<{ deleted: boolean }>(`/api/categories/${id}`, {
      method: "DELETE",
    });
  },
  getProducts(params?: { archived?: boolean; itemType?: string }) {
    const sp = new URLSearchParams();
    if (params?.archived !== undefined) sp.set("archived", String(params.archived));
    if (params?.itemType) sp.set("itemType", params.itemType);
    const qs = sp.toString();
    return apiRequest<any[]>(`/api/products${qs ? `?${qs}` : ""}`);
  },
  createProduct(payload: Record<string, any>) {
    return apiRequest<any>("/api/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  bulkImportProducts(rows: Array<Record<string, any>>) {
    return apiRequest<{ imported_count: number; skipped_count: number; skipped: any[] }>("/api/products/bulk-import", {
      method: "POST",
      body: JSON.stringify(rows),
    });
  },
  updateProduct(id: string, payload: Record<string, any>) {
    return apiRequest<any>(`/api/products/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  archiveProduct(id: string, is_archived: boolean) {
    return apiRequest<any>(`/api/products/${id}/archive`, {
      method: "PATCH",
      body: JSON.stringify({ is_archived }),
    });
  },
  deleteProduct(id: string) {
    return apiRequest<{ deleted: boolean }>(`/api/products/${id}`, {
      method: "DELETE",
    });
  },
  restockProduct(id: string, quantity: number) {
    return apiRequest<any>(`/api/products/${id}/restock`, {
      method: "POST",
      body: JSON.stringify({ quantity }),
    });
  },
};

export const inventoryOpsApi = {
  getWarehouses() {
    return apiRequest<any[]>("/api/warehouses");
  },
  createWarehouse(payload: { code: string; name: string; address?: string; city?: string; is_default?: boolean }) {
    return apiRequest<any>("/api/warehouses", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getWarehouseStock(warehouseId?: string) {
    return apiRequest<any[]>(`/api/inventory/warehouse-stock${warehouseId ? `?warehouseId=${warehouseId}` : ""}`);
  },
  getMovements(params?: { productId?: string; type?: string }) {
    const sp = new URLSearchParams();
    if (params?.productId) sp.set("productId", params.productId);
    if (params?.type) sp.set("type", params.type);
    const qs = sp.toString();
    return apiRequest<any[]>(`/api/inventory/movements${qs ? `?${qs}` : ""}`);
  },
  recordMovement(payload: {
    product_id: string;
    warehouse_id?: string;
    batch_id?: string;
    movement_type: string;
    quantity: number;
    increase?: boolean;
    reference_no?: string;
    notes?: string;
  }) {
    return apiRequest<any>("/api/inventory/movements", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getBatches() {
    return apiRequest<any[]>("/api/inventory/batches");
  },
  createBatch(payload: {
    product_id: string;
    warehouse_id?: string;
    batch_number: string;
    mfg_date?: string;
    expiry_date?: string;
    quantity: number;
    cost_price?: number;
  }) {
    return apiRequest<any>("/api/inventory/batches", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getReservations() {
    return apiRequest<any[]>("/api/inventory/reservations");
  },
  reserveStock(payload: { product_id: string; quantity: number; reference_no: string; ttl_hours?: number }) {
    return apiRequest<any>("/api/inventory/reservations", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateReservation(id: string, action: "RELEASE" | "FULFILL") {
    return apiRequest<any>(`/api/inventory/reservations/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ action }),
    });
  },
  reconcileStock(items: Array<{ product_id: string; counted_quantity: number; notes?: string }>) {
    return apiRequest<any>("/api/inventory/reconcile", {
      method: "POST",
      body: JSON.stringify(items),
    });
  },
  getValuation() {
    return apiRequest<{
      total_skus: number;
      total_units: number;
      reserved_units: number;
      cost_valuation: number;
      retail_valuation: number;
      potential_margin: number;
      expiring_soon_batches: number;
    }>("/api/inventory/valuation");
  },
};

export const purchasesApi = {
  getOrders() {
    return apiRequest<any[]>("/api/purchases/orders");
  },
  createOrder(payload: {
    supplier_id: string;
    warehouse_id?: string;
    expected_date?: string;
    notes?: string;
    items: Array<{ product_id: string; ordered_qty: number; unit_cost: number; tax_rate?: number }>;
  }) {
    return apiRequest<any>("/api/purchases/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  approveOrder(id: string) {
    return apiRequest<any>(`/api/purchases/orders/${id}/approve`, { method: "PATCH" });
  },
  recordGrn(
    poId: string,
    payload: {
      warehouse_id?: string;
      notes?: string;
      items: Array<{ po_item_id: string; received_qty: number; batch_number?: string; expiry_date?: string }>;
    },
    receiptKey?: string,
  ) {
    return apiRequest<any>(`/api/purchases/orders/${poId}/grn`, {
      method: "POST",
      headers: receiptKey ? { "Idempotency-Key": receiptKey } : {},
      body: JSON.stringify(payload),
    });
  },
  getGrns() {
    return apiRequest<any[]>("/api/purchases/grns");
  },
  getInvoices() {
    return apiRequest<any[]>("/api/purchases/invoices");
  },
  createInvoice(payload: {
    po_id?: string;
    grn_id?: string;
    supplier_id: string;
    invoice_number: string;
    subtotal: number;
    tax_amount?: number;
    due_date?: string;
    notes?: string;
  }) {
    return apiRequest<any>("/api/purchases/invoices", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  payInvoice(id: string, payload: { amount: number; payment_mode?: string; reference_no?: string; notes?: string }) {
    return apiRequest<any>(`/api/purchases/invoices/${id}/pay`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getReturns() {
    return apiRequest<any[]>("/api/purchases/returns");
  },
  createReturn(payload: {
    po_id?: string;
    supplier_id: string;
    warehouse_id?: string;
    product_id: string;
    quantity: number;
    unit_cost?: number;
    reason?: string;
  }) {
    return apiRequest<any>("/api/purchases/returns", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

// ==========================================================
// ORDER, QUOTATION, INVOICE & PAYMENT SERVICE
// ==========================================================
export const ordersApi = {
  getOrders(status?: string) {
    return apiRequest<any[]>(`/api/orders${status ? `?status=${encodeURIComponent(status)}` : ""}`);
  },
  createOrder(
    items: Array<{ product_id: string; product_name: string; quantity: number; unit_price: number; discount_amount?: number }>,
    tableNumber?: string,
    customerId?: string,
    extra?: { customer_name?: string; shipping_address?: string; discount_amount?: number; status?: string; notes?: string }
  ) {
    return apiRequest<any>("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        items,
        table_number: tableNumber || null,
        customer_id: customerId || null,
        ...(extra || {}),
      }),
    });
  },
  updateOrder(id: string, payload: Record<string, any>) {
    return apiRequest<any>(`/api/orders/${id}`, { method: "PUT", body: JSON.stringify(payload) });
  },
  confirmOrder(id: string) {
    return apiRequest<any>(`/api/orders/${id}/confirm`, { method: "POST" });
  },
  fulfillOrder(id: string, lines: Array<{ order_item_id: string; fulfill_qty: number }>) {
    return apiRequest<any>(`/api/orders/${id}/fulfill`, { method: "POST", body: JSON.stringify(lines) });
  },
  cancelOrder(id: string, reason?: string) {
    return apiRequest<any>(`/api/orders/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) });
  },
  convertToInvoice(id: string, finalize = true) {
    return apiRequest<any>(`/api/orders/${id}/convert-invoice?finalize=${finalize}`, { method: "POST" });
  },
  convertToShipment(id: string) {
    return apiRequest<any>(`/api/orders/${id}/convert-shipment`, { method: "POST" });
  },
  sendEmail(payload: { to: string; subject: string; html: string; text: string }) {
    return apiRequest<{ status: string }>("/api/orders/send-email", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

export const quotationsApi = {
  list() {
    return apiRequest<any[]>("/api/quotations");
  },
  create(payload: Record<string, any>) {
    return apiRequest<any>("/api/quotations", { method: "POST", body: JSON.stringify(payload) });
  },
  update(id: string, payload: Record<string, any>) {
    return apiRequest<any>(`/api/quotations/${id}`, { method: "PUT", body: JSON.stringify(payload) });
  },
  duplicate(id: string) {
    return apiRequest<any>(`/api/quotations/${id}/duplicate`, { method: "POST" });
  },
  updateStatus(id: string, status: string) {
    return apiRequest<any>(`/api/quotations/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
  },
  share(id: string) {
    return apiRequest<{ share_token: string; share_path: string }>(`/api/quotations/${id}/share`, { method: "POST" });
  },
  convertToOrder(id: string) {
    return apiRequest<any>(`/api/quotations/${id}/convert-order`, { method: "POST" });
  },
  convertToInvoice(id: string, finalize = false) {
    return apiRequest<any>(`/api/quotations/${id}/convert-invoice?finalize=${finalize}`, { method: "POST" });
  },
};

export const invoicesApi = {
  list(params?: { docType?: string; status?: string; search?: string; fromDate?: string; toDate?: string }) {
    const sp = new URLSearchParams();
    if (params?.docType) sp.set("docType", params.docType);
    if (params?.status) sp.set("status", params.status);
    if (params?.search) sp.set("search", params.search);
    if (params?.fromDate) sp.set("fromDate", params.fromDate);
    if (params?.toDate) sp.set("toDate", params.toDate);
    const qs = sp.toString();
    return apiRequest<any[]>(`/api/invoices${qs ? `?${qs}` : ""}`);
  },
  getDetail(id: string) {
    return apiRequest<{ invoice: any; items: any[]; audit_logs: any[]; allocations: any[]; business: any }>(`/api/invoices/${id}`);
  },
  create(payload: Record<string, any>) {
    return apiRequest<any>("/api/invoices", { method: "POST", body: JSON.stringify(payload) });
  },
  updateDraft(id: string, payload: Record<string, any>) {
    return apiRequest<any>(`/api/invoices/${id}`, { method: "PUT", body: JSON.stringify(payload) });
  },
  finalize(id: string) {
    return apiRequest<any>(`/api/invoices/${id}/finalize`, { method: "POST" });
  },
  convertProforma(id: string) {
    return apiRequest<any>(`/api/invoices/${id}/convert`, { method: "POST" });
  },
  duplicate(id: string) {
    return apiRequest<any>(`/api/invoices/${id}/duplicate`, { method: "POST" });
  },
  share(id: string) {
    return apiRequest<{ share_token: string; share_path: string }>(`/api/invoices/${id}/share`, { method: "POST" });
  },
  cancel(id: string, reason: string) {
    return apiRequest<any>(`/api/invoices/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) });
  },
};

export const paymentsApi = {
  list() {
    return apiRequest<{
      summary: { total_collected: number; total_receivable: number; overdue_amount: number; unallocated_advances: number };
      payments: any[];
    }>("/api/payments");
  },
  recordPayment(payload: Record<string, any>) {
    return apiRequest<any>("/api/payments", { method: "POST", body: JSON.stringify(payload) });
  },
  allocateAdvance(id: string, allocations: Array<{ invoice_id: string; amount: number }>) {
    return apiRequest<any>(`/api/payments/${id}/allocate`, { method: "POST", body: JSON.stringify(allocations) });
  },
  refund(id: string, notes?: string) {
    return apiRequest<any>(`/api/payments/${id}/refund`, { method: "POST", body: JSON.stringify({ notes }) });
  },
};

// ==========================================================
// LOGISTICS, DRIVERS, VEHICLES & ANALYTICS/REPORTS
// ==========================================================
export const fleetApi = {
  getLinkableDriverAccounts() {
    return apiRequest<{ id: string; full_name: string | null; email: string; driver_id: string | null }[]>("/api/drivers/linkable-accounts");
  },
  saveDriverLinks(id: string, accountId: string | null, vehicleId: string | null) {
    return apiRequest<{ saved: boolean }>(`/api/drivers/${id}/links`, {
      method: "PUT",
      body: JSON.stringify({ account_id: accountId, vehicle_id: vehicleId }),
    });
  },
  getDrivers() {
    return apiRequest<any[]>("/api/drivers");
  },
  createDriver(payload: Record<string, any>) {
    return apiRequest<any>("/api/drivers", { method: "POST", body: JSON.stringify(payload) });
  },
  updateDriver(id: string, payload: Record<string, any>) {
    return apiRequest<any>(`/api/drivers/${id}`, { method: "PUT", body: JSON.stringify(payload) });
  },
  updateDriverStatus(id: string, availability_status: string) {
    return apiRequest<any>(`/api/drivers/${id}/status`, { method: "PATCH", body: JSON.stringify({ availability_status }) });
  },
  getDriverHistory(id: string) {
    return apiRequest<{ driver: any; assignments: any[] }>(`/api/drivers/${id}/history`);
  },
  getVehicles() {
    return apiRequest<any[]>("/api/vehicles");
  },
  createVehicle(payload: Record<string, any>) {
    return apiRequest<any>("/api/vehicles", { method: "POST", body: JSON.stringify(payload) });
  },
  updateVehicle(id: string, payload: Record<string, any>) {
    return apiRequest<any>(`/api/vehicles/${id}`, { method: "PUT", body: JSON.stringify(payload) });
  },
  updateVehicleStatus(id: string, availability_status: string) {
    return apiRequest<any>(`/api/vehicles/${id}/status`, { method: "PATCH", body: JSON.stringify({ availability_status }) });
  },
  getVehicleHistory(id: string) {
    return apiRequest<{ vehicle: any; assignments: any[] }>(`/api/vehicles/${id}/history`);
  },
};

export const shipmentsApi = {
  list(params?: { status?: string; search?: string }) {
    const sp = new URLSearchParams();
    if (params?.status) sp.set("status", params.status);
    if (params?.search) sp.set("search", params.search);
    const qs = sp.toString();
    return apiRequest<any[]>(`/api/shipments${qs ? `?${qs}` : ""}`);
  },
  getDetail(id: string) {
    return apiRequest<{ shipment: any; items: any[]; history: any[] }>(`/api/shipments/${id}`);
  },
  create(payload: Record<string, any>) {
    return apiRequest<any>("/api/shipments", { method: "POST", body: JSON.stringify(payload) });
  },
  assign(id: string, payload: { driver_id?: string; vehicle_id?: string; scheduled_pickup_at?: string; estimated_delivery_date?: string }) {
    return apiRequest<any>(`/api/shipments/${id}/assign`, { method: "POST", body: JSON.stringify(payload) });
  },
  updateStatus(id: string, payload: Record<string, any>) {
    return apiRequest<any>(`/api/shipments/${id}/status`, { method: "PATCH", body: JSON.stringify(payload) });
  },
  trackPublic(trackingNumber: string) {
    return apiRequest<any>(`/api/shipments/track/${encodeURIComponent(trackingNumber)}`);
  },
};

export const analyticsApi = {
  async checkHealth(): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/health`);
      return res.ok;
    } catch {
      return false;
    }
  },
  getDashboard() {
    return apiRequest<{
      stats: {
        totalRevenue: number;
        completedOrders: number;
        activeSKUs: number;
        inventoryValue: number;
        lowStockCount: number;
        totalPurchases?: number;
        outstandingReceivables?: number;
        outstandingPayables?: number;
        pendingOrders?: number;
        activeShipments?: number;
        deliveredShipments?: number;
        failedDeliveries?: number;
      };
      lowStockProducts: any[];
      categoryStockData: any[];
      revenueTrendData: any[];
      orderTrendData: any[];
      topSellingProducts: any[];
      categoryRevenueData: any[];
      recentTransactions?: any[];
    }>("/api/analytics/dashboard");
  },
  getOverview() {
    return apiRequest<{
      salesData: {
        last30DaysRevenue: number;
        last7DaysRevenue: number;
        totalOrders: number;
        avgOrderValue: number;
        forecastNext90Days: number;
      };
      performanceData: {
        inventoryValue: number;
        stockToSalesRatio: number;
        daysOfSupply: number;
      };
    }>("/api/analytics/overview");
  },
  getReports(params?: { period?: string; fromDate?: string; toDate?: string }) {
    const sp = new URLSearchParams();
    if (params?.period) sp.set("period", params.period);
    if (params?.fromDate) sp.set("fromDate", params.fromDate);
    if (params?.toDate) sp.set("toDate", params.toDate);
    const qs = sp.toString();
    return apiRequest<{
      fromDate: string;
      toDate: string;
      period: string;
      salesSeries: any[];
      customerSales: any[];
      productSales: any[];
      inventoryReport: any[];
      paymentReport: any[];
      shipmentReport: any[];
    }>(`/api/analytics/reports${qs ? `?${qs}` : ""}`);
  },
  getPredictions() {
    return apiRequest<PredictionResponse[]>("/api/analytics/predictions", {
      method: "POST",
    });
  },
  getChatContext() {
    return apiRequest<{ products: any[]; recentOrders: any[] }>("/api/analytics/chat-context");
  },
};

// ==========================================================
// P2 BATCH A: ACCOUNTING, ADVANCED WAREHOUSE & PRODUCTIVITY
// ==========================================================
export const accountingApi = {
  listRecurring() {
    return apiRequest<any[]>("/api/accounting/recurring");
  },
  createRecurring(payload: Record<string, any>) {
    return apiRequest<any>("/api/accounting/recurring", { method: "POST", body: JSON.stringify(payload) });
  },
  toggleRecurring(id: string) {
    return apiRequest<any>(`/api/accounting/recurring/${id}/toggle`, { method: "PATCH" });
  },
  runDueRecurring() {
    return apiRequest<{ generated_count: number }>("/api/accounting/recurring/run-due", { method: "POST" });
  },
  setInvoiceTemplate(id: string, template_name: string) {
    return apiRequest<any>(`/api/accounting/invoices/${id}/template`, {
      method: "PATCH",
      body: JSON.stringify({ template_name }),
    });
  },
  getUpiQr(invoiceId: string) {
    return apiRequest<{ invoice_number: string; amount: number; upi_uri: string }>(`/api/accounting/upi-qr/${invoiceId}`);
  },
  generateEInvoice(invoiceId: string) {
    return apiRequest<{ invoice_number: string; irn_number: string }>(`/api/accounting/invoices/${invoiceId}/einvoice`, {
      method: "POST",
    });
  },
  generateEWayBill(invoiceId: string, vehicle_number?: string) {
    return apiRequest<{ invoice_number: string; eway_bill_number: string }>(
      `/api/accounting/invoices/${invoiceId}/eway-bill`,
      { method: "POST", body: JSON.stringify({ vehicle_number: vehicle_number || "FLEET" }) }
    );
  },
  bulkGenerateInvoices(order_ids: string[]) {
    return apiRequest<{ generated_count: number; invoices: any[] }>("/api/accounting/bulk-invoices", {
      method: "POST",
      body: JSON.stringify({ order_ids }),
    });
  },
  listPaymentLinks() {
    return apiRequest<any[]>("/api/accounting/payment-links");
  },
  createPaymentLink(invoice_id: string, gateway_provider = "RAZORPAY_SIM") {
    return apiRequest<any>("/api/accounting/payment-links", {
      method: "POST",
      body: JSON.stringify({ invoice_id, gateway_provider }),
    });
  },
  inspectPaymentLink(token: string) {
    return apiRequest<{ link: any; upi_uri: string }>(`/api/accounting/payment-links/pay/${token}`);
  },
  completePaymentLink(token: string, payment_mode = "UPI", reference_no?: string) {
    return apiRequest<{ status: string; paid_at: string; reference_no: string }>(
      `/api/accounting/payment-links/pay/${token}`,
      { method: "POST", body: JSON.stringify({ payment_mode, reference_no }) }
    );
  },
  triggerWebhook(rawPayload: string, signatureHex: string) {
    return apiRequest<{ verified: boolean; status: string }>("/api/accounting/webhooks/payment", {
      method: "POST",
      headers: { "X-Webhook-Signature": signatureHex },
      body: rawPayload,
    });
  },
  listBankTransactions() {
    return apiRequest<any[]>("/api/accounting/bank-transactions");
  },
  importBankTransactions(rows: Array<{ tx_date: string; description: string; reference_no?: string; tx_type?: string; amount: number }>) {
    return apiRequest<{ imported_count: number }>("/api/accounting/bank-transactions/import", {
      method: "POST",
      body: JSON.stringify(rows),
    });
  },
  autoReconcileBank() {
    return apiRequest<{ matched_count: number }>("/api/accounting/bank-transactions/auto-reconcile", {
      method: "POST",
    });
  },
  listExpenseCategories() {
    return apiRequest<any[]>("/api/accounting/expense-categories");
  },
  createExpenseCategory(name: string, description?: string) {
    return apiRequest<any>("/api/accounting/expense-categories", {
      method: "POST",
      body: JSON.stringify({ name, description }),
    });
  },
  listExpenses() {
    return apiRequest<any[]>("/api/accounting/expenses");
  },
  createExpense(payload: Record<string, any>) {
    return apiRequest<any>("/api/accounting/expenses", { method: "POST", body: JSON.stringify(payload) });
  },
  deleteExpense(id: string) {
    return apiRequest<{ deleted: boolean }>(`/api/accounting/expenses/${id}`, { method: "DELETE" });
  },
  getFinancialStatements() {
    return apiRequest<{
      profit_and_loss: any;
      cash_flow: any;
      ar_ageing: Record<string, number>;
      ap_ageing: Record<string, number>;
      tax_summary: any;
    }>("/api/accounting/statements/financials");
  },
  exportTallyXml() {
    return apiTextRequest("/api/accounting/exports/tally");
  },
  exportZohoCsv() {
    return apiTextRequest("/api/accounting/exports/zoho");
  },
};

export const advancedInventoryApi = {
  listBins() {
    return apiRequest<any[]>("/api/inventory/bins");
  },
  createBin(payload: Record<string, any>) {
    return apiRequest<any>("/api/inventory/bins", { method: "POST", body: JSON.stringify(payload) });
  },
  listTransfers() {
    return apiRequest<any[]>("/api/inventory/transfers");
  },
  createTransfer(payload: Record<string, any>) {
    return apiRequest<any>("/api/inventory/transfers", { method: "POST", body: JSON.stringify(payload) });
  },
  scanBarcode(code: string) {
    return apiRequest<any>(`/api/inventory/scan?code=${encodeURIComponent(code)}`);
  },
  expireOverdueReservations() {
    return apiRequest<{ expired_count: number }>("/api/inventory/reservations/expire-overdue", { method: "POST" });
  },
  getAgeingReport() {
    return apiRequest<any[]>("/api/inventory/ageing-report");
  },
  getValuationMethods() {
    return apiRequest<any[]>("/api/inventory/valuation-methods");
  },
  listAdjustmentRequests() {
    return apiRequest<any[]>("/api/inventory/adjustments/requests");
  },
  submitAdjustmentRequest(payload: Record<string, any>) {
    return apiRequest<any>("/api/inventory/adjustments/requests", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  decideAdjustmentRequest(id: string, decision: "APPROVE" | "REJECT") {
    return apiRequest<any>(`/api/inventory/adjustments/requests/${id}/decide`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    });
  },
};

export const productivityApi = {
  search(query: string) {
    return apiRequest<{ query: string; results: Array<{ kind: string; route: string; id: string; title: string; subtitle: string }> }>(
      `/api/productivity/search?q=${encodeURIComponent(query)}`
    );
  },
  listSavedFilters(module?: string) {
    const qs = module ? `?module=${encodeURIComponent(module)}` : "";
    return apiRequest<any[]>(`/api/productivity/saved-filters${qs}`);
  },
  saveFilter(payload: { module_name: string; filter_name: string; filter_json: string }) {
    return apiRequest<any>("/api/productivity/saved-filters", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  deleteFilter(id: string) {
    return apiRequest<{ deleted: boolean }>(`/api/productivity/saved-filters/${id}`, { method: "DELETE" });
  },
  listCustomFields() {
    return apiRequest<any[]>("/api/productivity/custom-fields");
  },
  createCustomField(payload: { entity_type: string; field_label: string; field_key?: string; field_type?: string }) {
    return apiRequest<any>("/api/productivity/custom-fields", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  listNotes(entityType?: string, entityId?: string) {
    const sp = new URLSearchParams();
    if (entityType) sp.set("entityType", entityType);
    if (entityId) sp.set("entityId", entityId);
    const qs = sp.toString();
    return apiRequest<any[]>(`/api/productivity/notes${qs ? `?${qs}` : ""}`);
  },
  addNote(payload: { entity_type: string; entity_id: string; entry_kind?: string; title?: string; content_or_data: string }) {
    return apiRequest<any>("/api/productivity/notes", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getActivityTimeline() {
    return apiRequest<any[]>("/api/productivity/activity");
  },
  runBulkOps(payload: { entity: "PRODUCT" | "ORDER"; operation: string; ids: string[]; value?: number; status?: string }) {
    return apiRequest<{ updated_count: number; entity: string; operation: string }>("/api/productivity/bulk-ops", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  validateImport(target: "PRODUCT" | "CUSTOMER", csv: string) {
    return apiRequest<{ target: string; valid_count: number; error_count: number; valid_rows: any[]; error_rows: any[] }>(
      "/api/productivity/validate-import",
      { method: "POST", body: JSON.stringify({ target, csv }) }
    );
  },
  listDocSequences() {
    return apiRequest<any[]>("/api/productivity/doc-sequences");
  },
  upsertDocSequence(payload: { doc_type: string; prefix: string; separator_char: string; next_number: number; pad_digits: number }) {
    return apiRequest<any>("/api/productivity/doc-sequences", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
};

// ==========================================================
// P2 BATCH B: ADVANCED LOGISTICS, CUSTOMER PORTAL & NOTIFICATIONS
// ==========================================================
export const advancedLogisticsApi = {
  listZones() {
    return apiRequest<any[]>("/api/logistics/zones");
  },
  createZone(payload: Record<string, any>) {
    return apiRequest<any>("/api/logistics/zones", { method: "POST", body: JSON.stringify(payload) });
  },
  deleteZone(id: string) {
    return apiRequest<{ deleted: boolean }>(`/api/logistics/zones/${id}`, { method: "DELETE" });
  },
  listRateCards() {
    return apiRequest<any[]>("/api/logistics/rate-cards");
  },
  createRateCard(payload: Record<string, any>) {
    return apiRequest<any>("/api/logistics/rate-cards", { method: "POST", body: JSON.stringify(payload) });
  },
  deleteRateCard(id: string) {
    return apiRequest<{ deleted: boolean }>(`/api/logistics/rate-cards/${id}`, { method: "DELETE" });
  },
  calculateQuote(payload: Record<string, any>) {
    return apiRequest<{
      pricing_source: string;
      distance_km: number;
      weight_kg: number;
      base_fee: number;
      weight_charge: number;
      distance_charge: number;
      total_shipping_charge: number;
      eta_minutes: number;
    }>("/api/logistics/calculate-quote", { method: "POST", body: JSON.stringify(payload) });
  },
  updateGps(shipmentId: string, payload: { latitude: number; longitude: number; speed_kmph?: number; status_note?: string }) {
    return apiRequest<any>(`/api/logistics/shipments/${shipmentId}/gps`, { method: "POST", body: JSON.stringify(payload) });
  },
  getGpsTrail(shipmentId: string) {
    return apiRequest<any[]>(`/api/logistics/shipments/${shipmentId}/gps`);
  },
  getLiveMap() {
    return apiRequest<any[]>("/api/logistics/live-map");
  },
  optimizeRoute(depot_lat = 12.9716, depot_lng = 77.5946) {
    return apiRequest<{ stops_count: number; total_distance_km: number; estimated_total_minutes: number; stops: any[] }>(
      "/api/logistics/optimize-route",
      { method: "POST", body: JSON.stringify({ depot_lat, depot_lng }) }
    );
  },
  generateOtp(shipmentId: string) {
    return apiRequest<{ shipment_id: string; tracking_number: string; delivery_otp: string }>(
      `/api/logistics/shipments/${shipmentId}/generate-otp`,
      { method: "POST" }
    );
  },
  verifyPod(shipmentId: string, payload: Record<string, any>) {
    return apiRequest<any>(`/api/logistics/shipments/${shipmentId}/verify-pod`, { method: "POST", body: JSON.stringify(payload) });
  },
  configureCod(shipmentId: string, is_cod: boolean, cod_amount: number) {
    return apiRequest<any>(`/api/logistics/shipments/${shipmentId}/cod-setup`, {
      method: "POST",
      body: JSON.stringify({ is_cod, cod_amount }),
    });
  },
  reconcileCod(shipmentId: string) {
    return apiRequest<any>(`/api/logistics/shipments/${shipmentId}/cod-reconcile`, { method: "POST" });
  },
  listExceptions() {
    return apiRequest<any[]>("/api/logistics/exceptions");
  },
  reportException(payload: { shipment_id: string; reason_code: string; severity: string; description: string }) {
    return apiRequest<any>("/api/logistics/exceptions", { method: "POST", body: JSON.stringify(payload) });
  },
  resolveException(id: string, resolution_notes: string) {
    return apiRequest<any>(`/api/logistics/exceptions/${id}/resolve`, {
      method: "PATCH",
      body: JSON.stringify({ resolution_notes }),
    });
  },
  dispatch3pl(shipmentId: string, courier_partner: string) {
    return apiRequest<{ shipment_id: string; courier_partner: string; courier_awb: string; status: string }>(
      `/api/logistics/shipments/${shipmentId}/dispatch-3pl`,
      { method: "POST", body: JSON.stringify({ courier_partner }) }
    );
  },
};

export const portalApi = {
  async publicTrack(trackingNumber: string) {
    const res = await fetch(`${API_BASE_URL}/api/shipments/track/${encodeURIComponent(trackingNumber.trim())}`);
    if (!res.ok) throw new Error("Tracking number not found");
    return res.json() as Promise<any>;
  },
  getSummary(portalToken?: string) {
    return apiRequest<{ customer: any; outstanding_balance: number; invoices: any[]; orders: any[]; payments: any[]; shipments: any[] }>(
      "/api/portal/me/summary",
      portalToken ? { headers: { Authorization: `Bearer ${portalToken}` } } : {}
    );
  },
  getInvoice(invoiceId: string) {
    return apiRequest<{ invoice: any; items: any[] }>(`/api/portal/me/invoices/${invoiceId}`);
  },
  listReturns(portalToken?: string) {
    return apiRequest<any[]>("/api/portal/returns", portalToken ? { headers: { Authorization: `Bearer ${portalToken}` } } : {});
  },
  submitReturn(payload: Record<string, any>, portalToken?: string) {
    return apiRequest<any>("/api/portal/returns", {
      method: "POST",
      body: JSON.stringify(payload),
      ...(portalToken ? { headers: { Authorization: `Bearer ${portalToken}` } } : {}),
    });
  },
  decideReturn(id: string, status: string, resolution_notes: string) {
    return apiRequest<any>(`/api/portal/returns/${id}/decide`, {
      method: "PATCH",
      body: JSON.stringify({ status, resolution_notes }),
    });
  },
  listTickets(portalToken?: string) {
    return apiRequest<any[]>("/api/portal/tickets", portalToken ? { headers: { Authorization: `Bearer ${portalToken}` } } : {});
  },
  submitTicket(payload: Record<string, any>, portalToken?: string) {
    return apiRequest<any>("/api/portal/tickets", {
      method: "POST",
      body: JSON.stringify(payload),
      ...(portalToken ? { headers: { Authorization: `Bearer ${portalToken}` } } : {}),
    });
  },
  replyTicket(id: string, staff_reply: string, status = "RESOLVED") {
    return apiRequest<any>(`/api/portal/tickets/${id}/reply`, {
      method: "PATCH",
      body: JSON.stringify({ staff_reply, status }),
    });
  },
  listFeedback(portalToken?: string) {
    return apiRequest<any[]>("/api/portal/feedback", portalToken ? { headers: { Authorization: `Bearer ${portalToken}` } } : {});
  },
  submitFeedback(payload: Record<string, any>, portalToken?: string) {
    return apiRequest<any>("/api/portal/feedback", {
      method: "POST",
      body: JSON.stringify(payload),
      ...(portalToken ? { headers: { Authorization: `Bearer ${portalToken}` } } : {}),
    });
  },
};

export const notificationsApi = {
  list(channel?: string) {
    const qs = channel ? `?channel=${encodeURIComponent(channel)}` : "";
    return apiRequest<{ notifications: any[]; unread_count: number }>(`/api/notifications${qs}`);
  },
  send(payload: Record<string, any>) {
    return apiRequest<any>("/api/notifications/send", { method: "POST", body: JSON.stringify(payload) });
  },
  markRead(id: string) {
    return apiRequest<any>(`/api/notifications/${id}/read`, { method: "PATCH" });
  },
  markAllRead() {
    return apiRequest<{ marked_count: number }>("/api/notifications/mark-all-read", { method: "POST" });
  },
  retry(id: string) {
    return apiRequest<any>(`/api/notifications/${id}/retry`, { method: "POST" });
  },
  runAutomations() {
    return apiRequest<{ overdue_reminders: number; low_stock_alerts: number; delivery_delay_alerts: number; auto_retried: number }>(
      "/api/notifications/run-automations",
      { method: "POST" }
    );
  },
  listTemplates() {
    return apiRequest<any[]>("/api/notifications/templates");
  },
  createTemplate(payload: { template_code: string; channel: string; subject: string; body_template: string }) {
    return apiRequest<any>("/api/notifications/templates", { method: "POST", body: JSON.stringify(payload) });
  },
  deleteTemplate(id: string) {
    return apiRequest<{ deleted: boolean }>(`/api/notifications/templates/${id}`, { method: "DELETE" });
  },
  getPreferences() {
    return apiRequest<any>("/api/notifications/preferences");
  },
  updatePreferences(payload: Record<string, any>) {
    return apiRequest<any>("/api/notifications/preferences", { method: "PUT", body: JSON.stringify(payload) });
  },
};

export const driverPortalApi = {
  getMyParcels(driverToken?: string) {
    return apiRequest<{ driver: any; vehicle: { registration_number: string; vehicle_type: string } | null; stats: any; parcels: any[] }>(
      "/api/driver/me/parcels",
      driverToken ? { headers: { Authorization: `Bearer ${driverToken}` } } : {}
    );
  },
  updateAvailability(availability_status: "AVAILABLE" | "ON_TRIP" | "OFF_DUTY", driverToken?: string) {
    return apiRequest<any>("/api/driver/me/availability", {
      method: "PATCH",
      body: JSON.stringify({ availability_status }),
      ...(driverToken ? { headers: { Authorization: `Bearer ${driverToken}` } } : {}),
    });
  },
  progressParcel(shipmentId: string, payload: { status: string; location?: string; notes?: string }, driverToken?: string) {
    return apiRequest<{ shipment: any; delivery_otp?: string }>(`/api/driver/me/parcels/${shipmentId}/progress`, {
      method: "POST",
      body: JSON.stringify(payload),
      ...(driverToken ? { headers: { Authorization: `Bearer ${driverToken}` } } : {}),
    });
  },
  completeDelivery(shipmentId: string, payload: Record<string, any>, driverToken?: string) {
    return apiRequest<any>(`/api/driver/me/parcels/${shipmentId}/deliver`, {
      method: "POST",
      body: JSON.stringify(payload),
      ...(driverToken ? { headers: { Authorization: `Bearer ${driverToken}` } } : {}),
    });
  },
  shareGps(shipmentId: string, payload: { latitude: number; longitude: number; speed_kmph?: number; status_note?: string }, driverToken?: string) {
    return apiRequest<any>(`/api/driver/me/parcels/${shipmentId}/gps`, {
      method: "POST",
      body: JSON.stringify(payload),
      ...(driverToken ? { headers: { Authorization: `Bearer ${driverToken}` } } : {}),
    });
  },
};
