import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const frontend = "http://localhost:8080";
const gateway = "http://localhost:8081";

test.use({ channel: "msedge" });
test.skip(process.env.FUTUREKART_E2E !== "1", "Requires the local dev stack. Creates isolated test organizations.");

test.beforeEach(async ({ request }) => {
  const healthUrls = [
    `${frontend}/`,
    `${gateway}/actuator/health`,
    "http://localhost:8082/actuator/health",
    "http://localhost:8083/actuator/health",
    "http://localhost:8084/actuator/health",
    "http://localhost:8085/actuator/health",
    "http://localhost:8761/actuator/health",
    "http://localhost:5002/health",
  ];
  const deadline = Date.now() + 60_000;
  let unavailable = healthUrls;
  while (Date.now() < deadline) {
    const results = await Promise.all(healthUrls.map(async (url) => {
      try {
        const response = await request.get(url, { timeout: 5_000 });
        return response.status() < 200 || response.status() >= 400 ? url : null;
      } catch {
        return url;
      }
    }));
    unavailable = results.filter((url): url is string => url !== null);
    if (unavailable.length === 0) return;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(`FutureKart stack did not become healthy. Unavailable: ${unavailable.join(", ")}`);
});

test("links an existing driver, shows the assigned vehicle and shipment, and isolates organizations", async ({ request, page, browser }) => {
  test.setTimeout(90_000);
  const id = randomUUID();
  const password = randomUUID();
  const admin = { email: `audit-admin-${id}@example.test`, password };
  const otherAdmin = { email: `audit-other-${id}@example.test`, password };
  const driverLogin = { email: `audit-driver-${id}@example.test`, password };
  const api = (method: string, path: string, options?: { data?: object; token?: string }) =>
    call(request, method, path, options);

  const owner = await api("POST", "/api/auth/signup", { data: { ...admin, business_name: `Audit logistics ${id}` } });
  expect(owner.status()).toBe(201);
  const { token } = await owner.json();
  const other = await api("POST", "/api/auth/signup", { data: { ...otherAdmin, business_name: `Audit isolation ${id}` } });
  expect(other.status()).toBe(201);
  const { token: otherToken } = await other.json();

  const driverResponse = await api("POST", "/api/drivers", {
    token,
    data: { name: "Audit Driver Profile", phone: "5550100", license_number: id, email: "profile@example.test" },
  });
  expect(driverResponse.status()).toBe(201);
  const driver = await driverResponse.json();
  const registration = `AUDIT-${id.slice(0, 8)}`;
  const vehicleResponse = await api("POST", "/api/vehicles", { token, data: { registration_number: registration } });
  expect(vehicleResponse.status()).toBe(201);
  const vehicle = await vehicleResponse.json();

  const staff = await api("POST", "/api/users", { token, data: { ...driverLogin, full_name: "Audit Driver Login", role: "DRIVER" } });
  expect(staff.status()).toBe(201);
  const account = await staff.json();

  await signIn(page, driverLogin.email, password);
  await expect(page).toHaveURL(/\/driver$/);
  await expect(page.getByRole("alert")).toContainText("link this staff login");

  const office = await browser.newContext();
  try {
    const officePage = await office.newPage();
    await signIn(officePage, admin.email, password);
    await officePage.goto(`${frontend}/logistics`);
    await officePage.getByRole("tab", { name: /Drivers/ }).click();
    await officePage.getByRole("button", { name: "Account & vehicle" }).click();
    await officePage.getByRole("combobox", { name: "Driver login" }).click();
    await officePage.getByRole("option", { name: /Audit Driver Login/ }).click();
    await officePage.getByRole("combobox", { name: "Assigned vehicle" }).click();
    await officePage.getByRole("option", { name: registration }).click();
    await officePage.getByRole("button", { name: "Save assignments" }).click();
    await expect(officePage.getByText("Staff login linked", { exact: true })).toBeVisible();
  } finally {
    await office.close();
  }

  await page.reload();
  await expect(page.getByText(registration, { exact: false })).toBeVisible();
  await expect(page.getByText("No assigned parcels in this view.")).toBeVisible();
  const shipment = await api("POST", "/api/shipments", {
    token,
    data: {
      customer_name: "Audit recipient",
      pickup_address: "Audit pickup",
      delivery_address: "Audit destination",
      driver_id: driver.id,
      vehicle_id: vehicle.id,
    },
  });
  expect(shipment.status()).toBe(201);
  const parcel = await shipment.json();
  expect((await api("POST", `/api/logistics/shipments/${parcel.id}/cod-setup`, {
    token, data: { is_cod: true, cod_amount: 100 },
  })).status()).toBe(200);
  expect((await api("POST", `/api/logistics/shipments/${parcel.id}/dispatch-3pl`, {
    token, data: { courier_partner: "DELHIVERY" },
  })).status()).toBe(503);
  await page.getByRole("button", { name: "Refresh delivery queue" }).click();
  await expect(page.getByText(parcel.tracking_number, { exact: true })).toBeVisible();
  await expect(page.getByText("Audit destination", { exact: false })).toBeVisible();
  const clear = await api("POST", `/api/shipments/${parcel.id}/assign`, {
    token, data: { driver_id: "", vehicle_id: "" },
  });
  expect(clear.status()).toBe(200);
  expect(await clear.json()).toMatchObject({ driver_id: null, vehicle_id: null });
  await page.getByRole("button", { name: "Refresh delivery queue" }).click();
  await expect(page.getByText("No assigned parcels in this view.")).toBeVisible();
  expect((await api("POST", `/api/shipments/${parcel.id}/assign`, {
    token, data: { driver_id: driver.id, vehicle_id: vehicle.id },
  })).status()).toBe(200);

  const otherFleet = await api("GET", "/api/drivers", { token: otherToken });
  expect(otherFleet.status()).toBe(200);
  expect(await otherFleet.json()).toEqual([]);
  expect((await api("PUT", `/api/drivers/${driver.id}/links`, {
    token: otherToken, data: { account_id: null, vehicle_id: null },
  })).status()).toBe(404);

  const driverSession = await api("POST", "/api/auth/signin", { data: driverLogin });
  expect(driverSession.status()).toBe(200);
  const { token: driverToken } = await driverSession.json();
  for (const path of ["/api/drivers", "/api/vehicles", "/api/orders", "/api/notifications"]) {
    expect((await api("GET", path, { token: driverToken })).status(), path).toBe(403);
  }
  const parcelApi = (action: string, data: object) => api("POST", `/api/driver/me/parcels/${parcel.id}/${action}`, {
    token: driverToken, data,
  });
  const proof = { pod_receiver_name: "Audit recipient" };
  expect((await parcelApi("progress", { status: "DELIVERED" })).status()).toBe(409);
  expect((await parcelApi("deliver", proof)).status()).toBe(409);
  expect((await parcelApi("gps", { latitude: 100, longitude: 77 })).status()).toBe(400);
  expect((await parcelApi("gps", { latitude: 12.97, longitude: 77.59 })).status()).toBe(200);
  expect((await parcelApi("progress", { status: "PICKED_UP" })).status()).toBe(200);
  expect((await parcelApi("progress", { status: "IN_TRANSIT" })).status()).toBe(200);
  const outForDelivery = await parcelApi("progress", { status: "OUT_FOR_DELIVERY" });
  expect(outForDelivery.status()).toBe(200);
  const { delivery_otp: otp } = await outForDelivery.json();
  expect(otp).toMatch(/^\d{6}$/);
  expect((await parcelApi("deliver", { ...proof, otp: "000000" })).status()).toBe(400);
  expect((await parcelApi("deliver", { ...proof, otp, cod_collected: false })).status()).toBe(400);
  expect((await parcelApi("deliver", { ...proof, otp, cod_collected: true, cod_collected_amount: 101 })).status()).toBe(400);
  const delivered = await parcelApi("deliver", { ...proof, otp, cod_collected: true, cod_collected_amount: 50 });
  expect(delivered.status()).toBe(200);
  expect((await delivered.json()).cod_collected_amount).toBe(50);
  expect((await api("POST", `/api/logistics/shipments/${parcel.id}/cod-reconcile`, { token })).status()).toBe(409);
  expect((await parcelApi("progress", { status: "FAILED" })).status()).toBe(409);
  const publicTracking = await api("GET", `/api/shipments/track/${parcel.tracking_number}`);
  expect(publicTracking.status()).toBe(200);
  const tracking = await publicTracking.json();
  expect(tracking.status).toBe("DELIVERED");
  for (const field of ["customer_name", "delivery_address", "pickup_address", "current_lat", "current_lng"]) {
    expect(tracking).not.toHaveProperty(field);
  }
  for (const event of tracking.history) {
    expect(event).not.toHaveProperty("location");
    expect(event).not.toHaveProperty("notes");
  }
  const guest = await browser.newContext();
  try {
    const tracker = await guest.newPage();
    await tracker.goto(`${frontend}/portal`);
    await expect(tracker.getByRole("link", { name: "Customer sign in" })).toBeVisible();
    await tracker.goto(`${frontend}/track/${parcel.tracking_number}`);
    await expect(tracker.getByRole("heading", { name: "Public Shipment Tracker" })).toBeVisible();
    await expect(tracker.getByText(/Delivered/i).first()).toBeVisible();
  } finally {
    await guest.close();
  }
  const disabled = await api("PATCH", `/api/users/${account.id}/status`, { token, data: { is_active: false } });
  expect(disabled.status()).toBe(200);
  expect((await api("GET", "/api/driver/me/parcels", { token: driverToken })).status()).toBe(404);
});

test("checks staff API permissions and limits manager driver linking by primary branch", async ({ request, page }) => {
  test.setTimeout(60_000);
  const id = randomUUID();
  const password = randomUUID();
  const owner = await call(request, "POST", "/api/auth/signup", { data: {
    email: `audit-rbac-${id}@example.test`, password, business_name: `Audit roles ${id}`,
  } });
  expect(owner.status()).toBe(201);
  const { token } = await owner.json();
  const admin = (method: string, path: string, data?: object) => call(request, method, path, { token, data });
  const branchA = await admin("POST", "/api/branches", { code: "A", name: "Audit Branch A" });
  const branchB = await admin("POST", "/api/branches", { code: "B", name: "Audit Branch B" });
  expect(branchA.status()).toBe(201);
  expect(branchB.status()).toBe(201);
  const { id: branchAId } = await branchA.json();
  const { id: branchBId } = await branchB.json();

  async function createStaff(role: string, suffix: string, branchId: string) {
    const email = `audit-${suffix}-${id}@example.test`;
    const result = await admin("POST", "/api/users", { email, password, full_name: suffix, role, branch_id: branchId });
    expect(result.status()).toBe(201);
    const account = await result.json();
    const login = await call(request, "POST", "/api/auth/signin", { data: { email, password } });
    expect(login.status()).toBe(200);
    return { id: account.id, email, token: (await login.json()).token as string };
  }

  const manager = await createStaff("MANAGER", "manager", branchAId);
  const accountant = await createStaff("ACCOUNTANT", "accountant", branchAId);
  const warehouse = await createStaff("WAREHOUSE_STAFF", "warehouse", branchAId);
  const homeDriver = await createStaff("DRIVER", "home-driver", branchAId);
  const awayDriver = await createStaff("DRIVER", "away-driver", branchBId);

  for (const [staff, path, code] of [
    [manager, "/api/orders", 200],
    [manager, "/api/portal/returns", 403],
    [accountant, "/api/invoices", 200],
    [accountant, "/api/drivers", 403],
    [warehouse, "/api/products", 200],
    [warehouse, "/api/invoices", 403],
    [warehouse, "/api/drivers/linkable-accounts", 403],
  ] as const) {
    expect((await call(request, "GET", path, { token: staff.token })).status(), path).toBe(code);
  }

  const candidates = await call(request, "GET", "/api/drivers/linkable-accounts", { token: manager.token });
  expect(candidates.status()).toBe(200);
  expect((await candidates.json()).map((account: { id: string }) => account.id)).toEqual([homeDriver.id]);

  const profile = await admin("POST", "/api/drivers", { name: "Audit branch driver", phone: "5550200", license_number: id });
  expect(profile.status()).toBe(201);
  const { id: driverId } = await profile.json();
  const link = (accountId: string) => call(request, "PUT", `/api/drivers/${driverId}/links`, {
    token: manager.token,
    data: { account_id: accountId, vehicle_id: null },
  });
  expect((await link(awayDriver.id)).status()).toBe(400);
  await signIn(page, manager.email, password);
  await page.goto(`${frontend}/logistics`);
  await page.getByRole("tab", { name: /Drivers/ }).click();
  await page.getByRole("button", { name: "Account & vehicle" }).click();
  await page.getByRole("combobox", { name: "Driver login" }).click();
  await expect(page.getByRole("option", { name: /away-driver/ })).toHaveCount(0);
  await page.getByRole("option", { name: /home-driver/ }).click();
  await page.getByRole("button", { name: "Save assignments" }).click();
  await expect(page.getByText("Staff login linked", { exact: true })).toBeVisible();
  const secondProfile = await admin("POST", "/api/drivers", { name: "Second profile", phone: "5550201", license_number: randomUUID() });
  expect(secondProfile.status()).toBe(201);
  const duplicateLink = await admin("PUT", `/api/drivers/${(await secondProfile.json()).id}/links`,
    { account_id: homeDriver.id, vehicle_id: null });
  expect(duplicateLink.status()).toBe(409);
  expect((await admin("GET", "/api/portal/returns")).status()).toBe(200);
  expect((await admin("PATCH", `/api/portal/returns/${randomUUID()}/decide`, { status: "APPROVED" })).status()).toBe(404);
  expect((await admin("PATCH", `/api/portal/tickets/${randomUUID()}/reply`, { status: "RESOLVED" })).status()).toBe(404);
});

test("opens the staff application routes in Edge", async ({ request, page }) => {
  test.setTimeout(120_000);
  const email = `audit-pages-${randomUUID()}@example.test`;
  const password = randomUUID();
  const signup = await call(request, "POST", "/api/auth/signup", { data: { email, password, business_name: "Audit routes" } });
  expect(signup.status()).toBe(201);
  await signIn(page, email, password);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.name));
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.origin === gateway && response.status() >= 400) errors.push(`${url.pathname} ${response.status()}`);
  });
  for (const path of [
    "/", "/customers", "/suppliers", "/inventory", "/purchases", "/billing", "/orders",
    "/quotations", "/invoices", "/payments", "/accounting", "/notifications", "/activity",
    "/logistics", "/reports", "/analytics", "/settings",
  ]) {
    await page.goto(`${frontend}${path}`);
    await expect(page).toHaveURL(`${frontend}${path}`);
    await expect(page.getByRole("heading", { level: 1 }).first(), path).toBeVisible();
    await page.waitForLoadState("networkidle");
  }
  expect(errors).toEqual([]);
});

test("persists an order invoice with line items and tracks partial cash receipts", async ({ request, page, browser }) => {
  test.setTimeout(60_000);
  const id = randomUUID();
  const credentials = { email: `audit-sales-${id}@example.test`, password: randomUUID() };
  const signup = await call(request, "POST", "/api/auth/signup", {
    data: { ...credentials, business_name: "Audit Sales" },
  });
  expect(signup.status()).toBe(201);
  const { token } = await signup.json();
  const api = (method: string, path: string, data?: object) => call(request, method, path, { token, data });
  const customerResponse = await api("POST", "/api/customers", { name: "Audit Customer", customer_type: "individual" });
  expect(customerResponse.status()).toBe(201);
  const customer = await customerResponse.json();
  const productResponse = await api("POST", "/api/products", {
    name: "Audit Product <snapshot>", sku: `AUDIT-${id}`, selling_price: 100, opening_stock: 10, stock_quantity: 10, tax_rate: 10,
  });
  expect(productResponse.status()).toBe(201);
  const product = await productResponse.json();
  const orderResponse = await api("POST", "/api/orders", {
    items: [{ product_id: product.id, quantity: 2 }], customer_id: customer.id, customer_name: customer.name, status: "pending",
  });
  expect(orderResponse.status()).toBe(201);
  const order = await orderResponse.json();
  const stock = await api("GET", "/api/products");
  expect(stock.status()).toBe(200);
  expect((await stock.json()).find((item: { id: string }) => item.id === product.id).stock_quantity).toBe(8);
  const rejectedEdit = await api("PUT", `/api/orders/${order.id}`, {
    items: [{ product_id: product.id, quantity: 9 }], customer_id: customer.id, customer_name: customer.name,
  });
  expect(rejectedEdit.status()).toBe(400);
  const unchangedOrder = (await (await api("GET", "/api/orders")).json())
    .find((item: { id: string }) => item.id === order.id);
  expect(unchangedOrder.items).toHaveLength(1);
  expect(unchangedOrder.items[0].quantity).toBe(2);
  const unchangedStock = await api("GET", "/api/products");
  expect((await unchangedStock.json()).find((item: { id: string }) => item.id === product.id).stock_quantity).toBe(8);
  const conversion = await api("POST", `/api/orders/${order.id}/convert-invoice`);
  expect(conversion.status()).toBe(201);
  const { invoice } = await conversion.json();
  expect(invoice.total_amount).toBe(220);
  expect((await api("POST", `/api/accounting/invoices/${invoice.id}/einvoice`)).status()).toBe(503);
  expect((await api("POST", `/api/accounting/invoices/${invoice.id}/eway-bill`)).status()).toBe(503);

  const codProductResponse = await api("POST", "/api/products", {
    name: "Audit COD Product", sku: `COD-${id}`, selling_price: 100, opening_stock: 5, stock_quantity: 5, tax_rate: 10,
  });
  expect(codProductResponse.status()).toBe(201);
  const codProduct = await codProductResponse.json();
  const codOrderResponse = await api("POST", "/api/orders", {
    items: [{ product_id: codProduct.id, quantity: 1 }], customer_id: customer.id, customer_name: customer.name, status: "pending",
  });
  expect(codOrderResponse.status()).toBe(201);
  const codOrder = await codOrderResponse.json();
  const codInvoiceResponse = await api("POST", `/api/orders/${codOrder.id}/convert-invoice`);
  expect(codInvoiceResponse.status()).toBe(201);
  const codInvoice = (await codInvoiceResponse.json()).invoice;
  const codShipmentResponse = await api("POST", "/api/shipments", {
    order_id: codOrder.id, invoice_id: codInvoice.id, customer_name: customer.name,
    pickup_address: "Audit pickup", delivery_address: "Audit COD destination",
  });
  expect(codShipmentResponse.status()).toBe(201);
  const codShipment = await codShipmentResponse.json();
  expect((await api("POST", `/api/logistics/shipments/${codShipment.id}/cod-setup`, { is_cod: true, cod_amount: 110 })).status()).toBe(200);
  expect((await api("POST", `/api/logistics/shipments/${codShipment.id}/cod-reconcile`)).status()).toBe(400);
  expect((await api("POST", `/api/logistics/shipments/${codShipment.id}/verify-pod`, {
    pod_receiver_name: customer.name, cod_collected: false,
  })).status()).toBe(400);
  expect((await api("POST", `/api/logistics/shipments/${codShipment.id}/verify-pod`, {
    pod_receiver_name: customer.name, cod_collected: true, cod_collected_amount: 111,
  })).status()).toBe(400);
  expect((await api("POST", `/api/logistics/shipments/${codShipment.id}/verify-pod`, {
    pod_receiver_name: customer.name, cod_collected: true, cod_collected_amount: 50,
  })).status()).toBe(200);
  const codRace = await Promise.all([
    api("POST", `/api/logistics/shipments/${codShipment.id}/cod-reconcile`),
    api("POST", `/api/logistics/shipments/${codShipment.id}/cod-reconcile`),
  ]);
  expect(codRace.map((response) => response.status()).sort()).toEqual([200, 409]);
  const codInvoiceDetail = await api("GET", `/api/invoices/${codInvoice.id}`);
  expect((await codInvoiceDetail.json()).invoice).toMatchObject({ paid_amount: 50, balance_due: 60, status: "PARTIAL" });

  const detail = async () => {
    const response = await api("GET", `/api/invoices/${invoice.id}`);
    expect(response.status()).toBe(200);
    return response.json();
  };
  expect((await detail()).items).toHaveLength(1);
  expect((await detail()).invoice.order_id).toBe(order.id);
  const snapshot = (await detail()).items[0];
  expect((await api("PUT", `/api/products/${product.id}`, {
    name: "New product name", sku: `AUDIT-${id}`, selling_price: 170, tax_rate: 15, stock_quantity: 8,
  })).status()).toBe(200);
  expect((await api("PATCH", `/api/products/${product.id}/archive`, { is_archived: true })).status()).toBe(200);
  expect((await detail()).items[0]).toEqual(snapshot);
  expect((await api("PUT", `/api/invoices/${invoice.id}`, {
    items: [{ product_name: "Changed", quantity: 1, unit_price: 5 }],
  })).status()).toBe(409);

  await page.addInitScript(() => {
    window.print = () => { document.documentElement.dataset.printRequested = "true"; };
  });
  await signIn(page, credentials.email, credentials.password);
  await page.goto(`${frontend}/invoices`);
  await page.getByTitle("Preview & Print/Download").last().click();
  const preview = page.getByRole("dialog");
  const downloadPromise = page.waitForEvent("download");
  await preview.getByRole("button", { name: "Download", exact: true }).click();
  const downloadPath = await (await downloadPromise).path();
  expect(downloadPath).toBeTruthy();
  const html = await readFile(downloadPath!, "utf-8");
  expect(html).toContain("Audit Product &lt;snapshot&gt;");
  await preview.getByRole("button", { name: "Print / PDF" }).click();
  const printDocument = page.frameLocator('iframe[title="Invoice print document"]');
  await expect(printDocument.locator("html")).toHaveAttribute("data-print-requested", "true");
  await expect(printDocument.getByText("Audit Product <snapshot>")).toBeVisible();
  const pdfPage = await browser.newPage();
  try {
    await pdfPage.setContent(html);
    expect((await pdfPage.pdf({ format: "A4" })).subarray(0, 5).toString()).toBe("%PDF-");
  } finally {
    await pdfPage.close();
  }

  const duplicate = await api("POST", `/api/invoices/${invoice.id}/duplicate`);
  expect(duplicate.status()).toBe(201);
  const copied = await duplicate.json();
  expect(copied.invoice).toMatchObject({ status: "DRAFT", total_amount: 220 });
  expect(copied.items[0]).toMatchObject({ product_name: snapshot.product_name, unit_price: snapshot.unit_price });
  const finalize = await api("POST", `/api/invoices/${copied.invoice.id}/finalize`);
  expect(finalize.status()).toBe(200);
  expect((await api("POST", `/api/invoices/${copied.invoice.id}/cancel`, { reason: "Audit fixture" })).status()).toBe(200);
  const credit = await api("POST", "/api/invoices", {
    doc_type: "CREDIT_NOTE", parent_invoice_id: invoice.id, customer_id: customer.id, customer_name: customer.name,
    items: [{ product_name: snapshot.product_name, quantity: 1, unit_price: 10 }], issue_now: true,
  });
  expect(credit.status()).toBe(201);
  const { invoice: creditNote } = await credit.json();
  expect((await api("POST", "/api/payments", {
    customer_id: customer.id, payment_mode: "CASH", amount: 10,
    allocations: [{ invoice_id: creditNote.id, amount: 10 }],
  })).status()).toBe(400);
  expect((await api("POST", "/api/accounting/payment-links", { invoice_id: creditNote.id })).status()).toBe(400);
  let lastReceiptId = "";
  for (const [amount, outstanding] of [[50, 170], [170, 0]]) {
    const receipt = await api("POST", "/api/payments", {
      customer_id: customer.id, customer_name: customer.name, payment_mode: "CASH", amount,
      allocations: [{ invoice_id: invoice.id, amount }],
    });
    expect(receipt.status()).toBe(201);
    lastReceiptId = (await receipt.json()).payment.id;
    expect((await detail()).invoice.balance_due).toBe(outstanding);
    expect((await api("POST", `/api/invoices/${invoice.id}/cancel`, { reason: "Audit fixture" })).status()).toBe(409);
  }
  const refunds = await Promise.all([
    api("POST", `/api/payments/${lastReceiptId}/refund`, { notes: "Audit refund" }),
    api("POST", `/api/payments/${lastReceiptId}/refund`, { notes: "Audit refund" }),
  ]);
  expect(refunds.map((response) => response.status()).sort()).toEqual([200, 400]);
  expect((await detail()).invoice).toMatchObject({ balance_due: 170, paid_amount: 50, status: "PARTIAL" });
});

test("activates a driver with an administrator invitation and accepts it once", async ({ request, page }) => {
  const id = randomUUID();
  const password = randomUUID();
  const email = `audit-invite-driver-${id}@example.test`;
  const signup = await call(request, "POST", "/api/auth/signup", {
    data: { email: `audit-invite-admin-${id}@example.test`, password: randomUUID(), business_name: "Audit invitation" },
  });
  expect(signup.status()).toBe(201);
  const { token } = await signup.json();
  const invite = await call(request, "POST", "/api/users", {
    token, data: { email, full_name: "Invited Audit Driver", role: "DRIVER", invite: true },
  });
  expect(invite.status()).toBe(201);
  const account = await invite.json();
  expect(account.is_active).toBe(false);
  expect(account.invitation_token).toBeTruthy();
  await page.goto(`${frontend}/auth#driver-invite=${account.invitation_token}`);
  await page.getByLabel("New password").fill(password);
  await page.getByRole("button", { name: "Activate account" }).click();
  await expect(page.getByRole("button", { name: "Sign In", exact: true })).toBeVisible();
  const replay = await call(request, "POST", "/api/auth/reset-password", {
    data: { token: account.invitation_token, new_password: randomUUID() },
  });
  expect(replay.status()).toBe(400);
  const recovery = await call(request, "POST", "/api/auth/forgot-password", { data: { email } });
  expect(recovery.status()).toBe(503);
  expect(await recovery.json()).not.toHaveProperty("dev_reset_token");
  await signIn(page, email, password);
  await expect(page).toHaveURL(/\/driver$/);
});

test("invites a customer and restricts invoices and requests to their own account", async ({ request, page, browser }) => {
  test.setTimeout(75_000);
  const id = randomUUID();
  const password = randomUUID();
  const adminEmail = `audit-portal-admin-${id}@example.test`;
  const email = `audit-portal-customer-${id}@example.test`;
  const signup = await call(request, "POST", "/api/auth/signup", {
    data: { email: adminEmail, password, business_name: "Audit customer access" },
  });
  expect(signup.status()).toBe(201);
  const { token } = await signup.json();
  const admin = (method: string, path: string, data?: object) => call(request, method, path, { token, data });
  const customer = await admin("POST", "/api/customers", { name: "Audit Customer", email });
  const unrelated = await admin("POST", "/api/customers", {
    name: "Audit Customer", email: `audit-unrelated-${id}@example.test`,
  });
  expect(customer.status()).toBe(201);
  expect(unrelated.status()).toBe(201);
  const owner = await customer.json();
  const other = await unrelated.json();
  const invoiceFor = async (customerId: string, name: string) => {
    const response = await admin("POST", "/api/invoices", {
      customer_id: customerId, customer_name: "Audit Customer", issue_now: true,
      items: [{ product_name: name, quantity: 1, unit_price: 50 }],
    });
    expect(response.status()).toBe(201);
    return (await response.json()).invoice;
  };
  const ownInvoice = await invoiceFor(owner.id, "My invoice item");
  const otherInvoice = await invoiceFor(other.id, "Other invoice item");
  const second = await call(request, "POST", "/api/auth/signup", {
    data: { email: `audit-portal-other-org-${id}@example.test`, password, business_name: "Audit customer isolation" },
  });
  expect(second.status()).toBe(201);
  const secondToken = (await second.json()).token;
  const outsideInvite = await call(request, "POST", "/api/users/customer-invitations", {
    token: secondToken, data: { customer_id: owner.id },
  });
  expect(outsideInvite.status()).toBe(404);
  const outsideInvoice = await call(request, "POST", "/api/invoices", {
    token: secondToken,
    data: { customer_id: owner.id, issue_now: true, items: [{ product_name: "Audit fixture", quantity: 1, unit_price: 50 }] },
  });
  expect(outsideInvoice.status()).toBe(400);
  const unavailableMessaging = await admin("POST", "/api/notifications/send", {
    channel: "EMAIL", title: "Audit fixture", message: "Verify unavailable provider is reported",
  });
  expect(unavailableMessaging.status()).toBe(503);
  const inApp = await admin("POST", "/api/notifications/send", {
    channel: "IN_APP", title: "Audit fixture", message: "In-app notification",
  });
  expect(inApp.status()).toBe(201);
  const { id: noticeId } = await inApp.json();
  expect((await call(request, "PATCH", `/api/notifications/${noticeId}/read`, { token: secondToken })).status()).toBe(404);
  expect((await admin("PATCH", `/api/notifications/${noticeId}/read`)).status()).toBe(200);

  const office = await browser.newContext();
  let inviteLink: string;
  try {
    const officePage = await office.newPage();
    await signIn(officePage, adminEmail, password);
    await officePage.goto(`${frontend}/customers`);
    await officePage.getByRole("row").filter({ hasText: email }).getByRole("button", { name: "Invite to portal" }).click();
    inviteLink = await officePage.getByLabel("Invitation link").inputValue();
    expect(inviteLink).toContain("#customer-invite=");
  } finally {
    await office.close();
  }
  await page.goto(inviteLink!);
  await page.getByLabel("New password").fill(password);
  await page.getByRole("button", { name: "Activate account" }).click();
  await page.getByRole("button", { name: "Sign In", exact: true }).waitFor();
  await signIn(page, email, password);
  await expect(page).toHaveURL(/\/portal$/);
  await expect(page.getByText(ownInvoice.invoice_number, { exact: true })).toBeVisible();
  await expect(page.getByText(otherInvoice.invoice_number, { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "View invoice" }).click();
  await expect(page.getByText(/My invoice item/)).toBeVisible();
  const customerSession = await call(request, "POST", "/api/auth/signin", { data: { email, password } });
  expect(customerSession.status()).toBe(200);
  const session = await customerSession.json();
  const portal = (method: string, path: string, data?: object) => call(request, method, path, { token: session.token, data });
  expect((await portal("GET", `/api/portal/me/invoices/${otherInvoice.id}`)).status()).toBe(404);
  expect((await portal("GET", "/api/invoices")).status()).toBe(403);
  const ticket = await portal("POST", "/api/portal/tickets", { subject: "Invoice question", message: "Audit request" });
  expect(ticket.status()).toBe(201);
  expect((await ticket.json()).customer_id).toBe(owner.id);
  const disable = await admin("PATCH", `/api/users/${session.user.id}/status`, { is_active: false });
  expect(disable.status()).toBe(200);
  expect((await portal("GET", "/api/portal/me/summary")).status()).toBe(403);
});

test("receives a purchase in parts without duplicating goods and reconciles the supplier", async ({ request }) => {
  const id = randomUUID();
  const signup = await call(request, "POST", "/api/auth/signup", { data: {
    email: `audit-procurement-${id}@example.test`, password: randomUUID(), business_name: "Audit procurement",
  } });
  expect(signup.status()).toBe(201);
  const { token } = await signup.json();
  const api = (method: string, path: string, data?: object) => call(request, method, path, { token, data });
  const supplierResponse = await api("POST", "/api/suppliers", { name: "Audit Supplier" });
  expect(supplierResponse.status()).toBe(201);
  const supplier = await supplierResponse.json();
  const itemResponse = await api("POST", "/api/products", {
    name: "Procurement fixture", sku: `AUDIT-${id}`, selling_price: 30, stock_quantity: 0,
  });
  expect(itemResponse.status()).toBe(201);
  const item = await itemResponse.json();
  const purchase = await api("POST", "/api/purchases/orders", {
    supplier_id: supplier.id, items: [{ product_id: item.id, ordered_qty: 5, unit_cost: 20, tax_rate: 0 }],
  });
  expect(purchase.status()).toBe(201);
  const { order, items } = await purchase.json();
  expect((await api("PATCH", `/api/purchases/orders/${order.id}/approve`)).status()).toBe(200);
  const receipt = (quantity: number, key: string) => request.post(`${gateway}/api/purchases/orders/${order.id}/grn`, {
    headers: { Authorization: `Bearer ${token}`, "Idempotency-Key": key },
    data: { items: [{ po_item_id: items[0].id, received_qty: quantity }] },
  });
  const partialKey = randomUUID();
  const responses = await Promise.all([receipt(2, partialKey), receipt(2, partialKey)]);
  expect(responses.map((response) => response.status()).sort()).toEqual([200, 201]);
  const receipts = await Promise.all(responses.map((response) => response.json()));
  expect(receipts[0].grn.id).toBe(receipts[1].grn.id);
  expect(receipts[0].po_status).toBe("PARTIAL");
  expect((await receipt(1, partialKey)).status()).toBe(409);
  expect((await receipt(4, randomUUID())).status()).toBe(400);
  const finalReceipt = await receipt(3, randomUUID());
  expect(finalReceipt.status()).toBe(201);
  expect((await finalReceipt.json()).po_status).toBe("RECEIVED");
  const stock = await api("GET", "/api/products");
  expect((await stock.json()).find((product: { id: string }) => product.id === item.id).stock_quantity).toBe(5);

  const bill = await api("POST", "/api/purchases/invoices", {
    supplier_id: supplier.id, po_id: order.id, invoice_number: `AUDIT-${id}`, subtotal: 100,
  });
  expect(bill.status()).toBe(201);
  const { id: billId } = await bill.json();
  expect((await api("POST", `/api/purchases/invoices/${billId}/pay`, { amount: 100.01 })).status()).toBe(400);
  const paid = await api("POST", `/api/purchases/invoices/${billId}/pay`, { amount: 100, payment_mode: "CASH" });
  expect(paid.status()).toBe(200);
  expect((await paid.json()).status).toBe("PAID");
  const ledger = await api("GET", `/api/suppliers/${supplier.id}/ledger`);
  expect(ledger.status()).toBe(200);
  expect((await ledger.json()).summary).toMatchObject({ total_purchased: 100, total_paid: 100, closing_balance: 0 });
});

test("replays stock operations safely and serializes concurrent last-unit deductions", async ({ request }) => {
  const id = randomUUID();
  const signup = await call(request, "POST", "/api/auth/signup", { data: {
    email: `audit-stock-${id}@example.test`, password: randomUUID(), business_name: "Audit stock consistency",
  } });
  expect(signup.status()).toBe(201);
  const { token } = await signup.json();
  const api = (method: string, path: string, data?: object, headers?: Record<string, string>) =>
    request.fetch(`${gateway}${path}`, {
      method,
      data,
      headers: { Authorization: `Bearer ${token}`, ...headers },
    });
  const createProduct = async (sku: string, stock: number) => {
    const response = await api("POST", "/api/products", {
      name: "Stock consistency fixture", sku, selling_price: 12.5, stock_quantity: stock,
    });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const replayProduct = await createProduct(`AUDIT-${id}-REPLAY`, 5);
  const replayKey = randomUUID();
  const deductBody = [{ product_id: replayProduct.id, quantity: 2 }];
  const original = await api("POST", "/api/products/deduct-stock", deductBody, { "Idempotency-Key": replayKey });
  const replay = await api("POST", "/api/products/deduct-stock", deductBody, { "Idempotency-Key": replayKey });
  expect(original.status()).toBe(200);
  expect(replay.status()).toBe(200);
  expect(await replay.json()).toEqual(await original.json());
  const conflictingReuse = await api("POST", "/api/products/deduct-stock", [
    { product_id: replayProduct.id, quantity: 1 },
  ], { "Idempotency-Key": replayKey });
  expect(conflictingReuse.status()).toBe(409);
  const restoreKey = randomUUID();
  const restoreBody = [{ product_id: replayProduct.id, quantity: 2 }];
  expect((await api("POST", "/api/products/restore-stock", restoreBody, { "Idempotency-Key": restoreKey })).status()).toBe(200);
  expect((await api("POST", "/api/products/restore-stock", restoreBody, { "Idempotency-Key": restoreKey })).status()).toBe(200);

  const contested = await createProduct(`AUDIT-${id}-LAST`, 1);
  const race = await Promise.all([
    api("POST", "/api/products/deduct-stock", [{ product_id: contested.id, quantity: 1 }], { "Idempotency-Key": randomUUID() }),
    api("POST", "/api/products/deduct-stock", [{ product_id: contested.id, quantity: 1 }], { "Idempotency-Key": randomUUID() }),
  ]);
  expect(race.map((response) => response.status()).sort()).toEqual([200, 400]);
  const productList = await api("GET", "/api/products");
  expect(productList.status()).toBe(200);
  const persisted = await productList.json();
  expect(persisted.find((product: { id: string }) => product.id === replayProduct.id).stock_quantity).toBe(5);
  expect(persisted.find((product: { id: string }) => product.id === contested.id).stock_quantity).toBe(0);
  const replayMovementsResponse = await api("GET", `/api/inventory/movements?productId=${replayProduct.id}`);
  expect(replayMovementsResponse.status()).toBe(200);
  const replayMovements = await replayMovementsResponse.json();
  expect(replayMovements.filter((movement: { reference_no: string }) =>
    movement.reference_no === replayKey || movement.reference_no === restoreKey)).toHaveLength(2);
  const contestedMovementsResponse = await api("GET", `/api/inventory/movements?productId=${contested.id}`);
  expect(contestedMovementsResponse.status()).toBe(200);
  const contestedMovements = await contestedMovementsResponse.json();
  expect(contestedMovements.filter((movement: { movement_type: string }) => movement.movement_type === "SALE")).toHaveLength(1);
});

async function call(
  request: APIRequestContext,
  method: string,
  path: string,
  options?: { data?: object; token?: string },
) {
  return request.fetch(`${gateway}${path}`, {
    method,
    data: options?.data,
    headers: options?.token ? { Authorization: `Bearer ${options.token}` } : {},
  });
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto(`${frontend}/auth`);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page).not.toHaveURL(/\/auth$/);
}
