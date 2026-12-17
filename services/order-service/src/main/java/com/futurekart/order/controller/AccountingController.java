package com.futurekart.order.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.futurekart.order.entity.*;
import com.futurekart.order.repository.*;
import com.futurekart.order.service.BillingSupportService;
import com.futurekart.order.service.GstCalculationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

@RestController
@RequestMapping("/api/accounting")
public class AccountingController {

    public record RecurringRequest(
            @NotBlank String profile_name,
            String customer_id,
            @NotBlank String customer_name,
            @NotBlank String frequency,
            @NotBlank String next_run_date,
            String template_name,
            String supply_type,
            @NotEmpty List<Map<String, Object>> items
    ) {}

    public record ExpenseRequest(
            String category_id,
            String category_name,
            @NotBlank String title,
            String vendor_name,
            @NotNull @DecimalMin("0.01") Double amount,
            Double tax_amount,
            String payment_mode,
            String reference_no,
            String expense_date,
            String notes
    ) {}

    public record BankTxRow(
            @NotBlank String tx_date,
            @NotBlank String description,
            String reference_no,
            String tx_type,
            @NotNull @DecimalMin("0.01") Double amount
    ) {}

    private final JdbcTemplate jdbc;
    private final InvoiceRepository invoiceRepo;
    private final OrderRepository orderRepo;
    private final OrderItemRepository orderItemRepo;
    private final PaymentRepository paymentRepo;
    private final PaymentAllocationRepository allocRepo;
    private final GstCalculationService gstCalc;
    private final BillingSupportService billingSupport;
    private final ObjectMapper mapper = new ObjectMapper();

    @Value("${gateway.webhook-secret:}")
    private String webhookSecret;

    @Value("${payments.simulation-enabled:false}")
    private boolean paymentSimulationEnabled;

    public AccountingController(
            JdbcTemplate jdbc,
            InvoiceRepository invoiceRepo,
            OrderRepository orderRepo,
            OrderItemRepository orderItemRepo,
            PaymentRepository paymentRepo,
            PaymentAllocationRepository allocRepo,
            GstCalculationService gstCalc,
            BillingSupportService billingSupport
    ) {
        this.jdbc = jdbc;
        this.invoiceRepo = invoiceRepo;
        this.orderRepo = orderRepo;
        this.orderItemRepo = orderItemRepo;
        this.paymentRepo = paymentRepo;
        this.allocRepo = allocRepo;
        this.gstCalc = gstCalc;
        this.billingSupport = billingSupport;
    }

    // ----------------------------------------------------------
    // RECURRING & AUTOMATIC INVOICES
    // ----------------------------------------------------------
    @GetMapping("/recurring")
    public List<Map<String, Object>> listRecurring(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList("SELECT * FROM recurring_invoices WHERE user_id = ? ORDER BY created_at DESC", userId);
    }

    @PostMapping("/recurring")
    @Transactional
    public ResponseEntity<?> createRecurring(@RequestHeader("X-User-Id") String userId, @Valid @RequestBody RecurringRequest body) throws Exception {
        double sub = 0.0, tax = 0.0;
        for (Map<String, Object> item : body.items()) {
            int qty = ((Number) item.getOrDefault("quantity", 1)).intValue();
            double price = ((Number) item.getOrDefault("unit_price", 0)).doubleValue();
            double rate = ((Number) item.getOrDefault("tax_rate", 5)).doubleValue();
            sub += qty * price;
            tax += (qty * price) * (rate / 100.0);
        }
        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        jdbc.update(
                """
                INSERT INTO recurring_invoices (id, user_id, profile_name, customer_id, customer_name, frequency, next_run_date,
                    template_name, supply_type, items_json, subtotal, tax_amount, total_amount, is_active, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?)
                """,
                id, userId, body.profile_name().trim(), body.customer_id(), body.customer_name().trim(),
                body.frequency().toUpperCase(), body.next_run_date(),
                body.template_name() != null ? body.template_name() : "MODERN",
                body.supply_type() != null ? body.supply_type() : "INTRA_STATE",
                mapper.writeValueAsString(body.items()),
                BillingSupportService.round2(sub), BillingSupportService.round2(tax),
                BillingSupportService.round2(sub + tax), now
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM recurring_invoices WHERE id = ?", id));
    }

    @PatchMapping("/recurring/{id}/toggle")
    public Map<String, Object> toggleRecurring(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        jdbc.update("UPDATE recurring_invoices SET is_active = NOT is_active WHERE id = ? AND user_id = ?", id, userId);
        return jdbc.queryForMap("SELECT * FROM recurring_invoices WHERE id = ? AND user_id = ?", id, userId);
    }

    @PostMapping("/recurring/run-due")
    @Transactional
    public Map<String, Object> runDueRecurring(@RequestHeader("X-User-Id") String userId) {
        int count = generateDueInvoicesForUser(userId);
        return Map.of("generated_count", count);
    }

    @Scheduled(fixedDelay = 300000)
    public void scheduledRecurringSweep() {
        try {
            String today = LocalDate.now().toString();
            List<String> usersWithDue = jdbc.queryForList(
                    "SELECT DISTINCT user_id FROM recurring_invoices WHERE is_active = TRUE AND next_run_date <= ?",
                    String.class, today
            );
            for (String uid : usersWithDue) {
                generateDueInvoicesForUser(uid);
            }
        } catch (Exception ignored) {
        }
    }

    private int generateDueInvoicesForUser(String userId) {
        String today = LocalDate.now().toString();
        List<Map<String, Object>> due = jdbc.queryForList(
                "SELECT * FROM recurring_invoices WHERE user_id = ? AND is_active = TRUE AND next_run_date <= ?",
                userId, today
        );
        int generated = 0;
        for (Map<String, Object> rec : due) {
            try {
                List<Map<String, Object>> rawItems = mapper.readValue(String.valueOf(rec.get("items_json")), new TypeReference<>() {});
                List<GstCalculationService.LineInput> lineInputs = rawItems.stream().map(m -> new GstCalculationService.LineInput(
                        m.get("product_id") != null ? String.valueOf(m.get("product_id")) : null,
                        String.valueOf(m.getOrDefault("product_name", "Item")),
                        null,
                        ((Number) m.getOrDefault("quantity", 1)).intValue(),
                        ((Number) m.getOrDefault("unit_price", 0)).doubleValue(),
                        "FLAT", 0.0,
                        ((Number) m.getOrDefault("tax_rate", 5)).doubleValue(), false
                )).toList();

                gstCalc.createInvoice(userId, new GstCalculationService.InvoiceSpec(
                        "SALES", null, null, null,
                        rec.get("customer_id") != null ? String.valueOf(rec.get("customer_id")) : null,
                        String.valueOf(rec.get("customer_name")), null, null, null, null,
                        String.valueOf(rec.getOrDefault("supply_type", "INTRA_STATE")), "EXCLUSIVE",
                        0.0, 0.0, 0.0, true, today, LocalDate.parse(today).plusDays(15).toString(),
                        "Net 15", null, "Auto-generated recurring invoice: " + rec.get("profile_name"), true, lineInputs
                ));

                LocalDate next = LocalDate.parse(String.valueOf(rec.get("next_run_date")));
                String freq = String.valueOf(rec.get("frequency"));
                next = switch (freq) {
                    case "WEEKLY" -> next.plusWeeks(1);
                    case "QUARTERLY" -> next.plusMonths(3);
                    case "YEARLY" -> next.plusYears(1);
                    default -> next.plusMonths(1);
                };
                jdbc.update("UPDATE recurring_invoices SET last_run_date = ?, next_run_date = ? WHERE id = ?",
                        today, next.toString(), rec.get("id"));
                generated++;
            } catch (Exception ignored) {
            }
        }
        return generated;
    }

    // ----------------------------------------------------------
    // TEMPLATES, UPI QR, E-INVOICING, E-WAY BILL & BULK INVOICES
    // ----------------------------------------------------------
    @PatchMapping("/invoices/{id}/template")
    @Transactional
    public Invoice setTemplateAndQr(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestBody Map<String, String> body
    ) {
        Invoice inv = invoiceRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Invoice not found"));
        if (body.get("template_name") != null) {
            inv.setTemplateName(body.get("template_name").trim().toUpperCase());
        }
        inv.setUpiQrPayload(buildUpiPayload(userId, inv));
        inv.setUpdatedAt(Instant.now().toString());
        return invoiceRepo.save(inv);
    }

    @GetMapping("/upi-qr/{invoiceId}")
    public Map<String, Object> getUpiQr(@PathVariable String invoiceId, @RequestHeader("X-User-Id") String userId) {
        Invoice inv = invoiceRepo.findByIdAndUserId(invoiceId, userId)
                .orElseThrow(() -> new IllegalArgumentException("Invoice not found"));
        String payload = buildUpiPayload(userId, inv);
        inv.setUpiQrPayload(payload);
        invoiceRepo.save(inv);
        return Map.of("invoice_number", inv.getInvoiceNumber(), "amount", inv.getBalanceDue(), "upi_uri", payload);
    }

    @PostMapping("/invoices/{id}/einvoice")
    public ResponseEntity<?> generateEInvoice(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        if (invoiceRepo.findByIdAndUserId(id, userId).isEmpty()) return ResponseEntity.notFound().build();
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(Map.of("error", "E-invoice generation requires a verified provider connection"));
    }

    @PostMapping("/invoices/{id}/eway-bill")
    public ResponseEntity<?> generateEWayBill(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId
    ) {
        if (invoiceRepo.findByIdAndUserId(id, userId).isEmpty()) return ResponseEntity.notFound().build();
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(Map.of("error", "E-way bill generation requires a verified provider connection"));
    }

    @PostMapping("/bulk-invoices")
    @Transactional
    public ResponseEntity<?> bulkGenerateFromOrders(
            @RequestHeader("X-User-Id") String userId,
            @RequestBody Map<String, List<String>> body
    ) {
        List<String> orderIds = body.getOrDefault("order_ids", List.of());
        if (orderIds.isEmpty()) return ResponseEntity.badRequest().body(Map.of("error", "Select at least one order"));
        List<Invoice> created = new ArrayList<>();
        for (String oid : orderIds) {
            Order o = orderRepo.findByIdAndUserId(oid, userId).orElse(null);
            if (o == null || "cancelled".equalsIgnoreCase(o.getStatus()) || o.getInvoiceId() != null) continue;
            List<OrderItem> oItems = orderItemRepo.findByOrderId(oid);
            if (oItems.isEmpty()) continue;
            List<GstCalculationService.LineInput> lineInputs = oItems.stream().map(oi -> new GstCalculationService.LineInput(
                    oi.getProductId(), oi.getProductName(), null, oi.getQuantity(), oi.getUnitPrice(),
                    "FLAT", oi.getDiscountAmount() != null ? oi.getDiscountAmount() : 0.0,
                    oi.getTaxRate() != null ? oi.getTaxRate() : 5.0, false
            )).toList();

            Map<String, Object> res = gstCalc.createInvoice(userId, new GstCalculationService.InvoiceSpec(
                    "SALES", null, o.getId(), o.getQuotationId(), o.getCustomerId(), o.getCustomerName(),
                    null, o.getShippingAddress(), o.getShippingAddress(), null, "INTRA_STATE", "EXCLUSIVE",
                    o.getDiscountAmount() != null ? o.getDiscountAmount() : 0.0,
                    0.0, 0.0, true, LocalDate.now().toString(), LocalDate.now().plusDays(15).toString(),
                    "Net 15", null, "Bulk generated from Order #" + o.getOrderNumber(), true, lineInputs
            ));
            Invoice inv = (Invoice) res.get("invoice");
            o.setInvoiceId(inv.getId());
            orderRepo.save(o);
            created.add(inv);
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("generated_count", created.size(), "invoices", created));
    }

    // ----------------------------------------------------------
    // PAYMENT LINKS, WEBHOOK VERIFICATION & BANK RECONCILIATION
    // ----------------------------------------------------------
    @GetMapping("/payment-links")
    public List<Map<String, Object>> listPaymentLinks(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList("SELECT * FROM payment_links WHERE user_id = ? ORDER BY created_at DESC", userId);
    }

    @PostMapping("/payment-links")
    @Transactional
    public ResponseEntity<?> createPaymentLink(
            @RequestHeader("X-User-Id") String userId,
            @RequestBody Map<String, String> body
    ) {
        String invoiceId = body.get("invoice_id");
        Invoice inv = invoiceRepo.findByIdAndUserId(invoiceId, userId)
                .orElseThrow(() -> new IllegalArgumentException("Invoice not found"));
        if (!Set.of("SALES", "DEBIT_NOTE").contains(inv.getDocType()) || !inv.isLocked()
                || "CANCELLED".equals(inv.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Payment links require an issued sales invoice or debit note"));
        }
        if (inv.getBalanceDue() <= 0.01) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invoice has no balance due"));
        }
        String id = UUID.randomUUID().toString();
        String token = UUID.randomUUID().toString().replace("-", "").substring(0, 24);
        String now = Instant.now().toString();
        jdbc.update(
                """
                INSERT INTO payment_links (id, user_id, invoice_id, invoice_number, customer_name, amount, link_token, gateway_provider, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)
                """,
                id, userId, inv.getId(), inv.getInvoiceNumber(), inv.getCustomerName(), inv.getBalanceDue(),
                token, body.getOrDefault("gateway_provider", "RAZORPAY_SIM"), now
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM payment_links WHERE id = ?", id));
    }

    @GetMapping("/payment-links/pay/{token}")
    public ResponseEntity<?> inspectPaymentLink(@PathVariable String token) {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM payment_links WHERE link_token = ?", token);
        if (rows.isEmpty()) return ResponseEntity.notFound().build();
        Map<String, Object> link = rows.get(0);
        String userId = String.valueOf(link.get("user_id"));
        String invId = String.valueOf(link.get("invoice_id"));
        Invoice inv = invoiceRepo.findByIdAndUserId(invId, userId).orElse(null);
        return ResponseEntity.ok(Map.of("link", link, "upi_uri", inv != null ? buildUpiPayload(userId, inv) : ""));
    }

    @PostMapping("/payment-links/pay/{token}")
    @Transactional
    public ResponseEntity<?> completePaymentLink(
            @PathVariable String token,
            @RequestBody(required = false) Map<String, String> body
    ) {
        if (!paymentSimulationEnabled) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Payment simulation is disabled. Configure a verified payment provider."));
        }
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM payment_links WHERE link_token = ?", token);
        if (rows.isEmpty()) return ResponseEntity.notFound().build();
        Map<String, Object> link = rows.get(0);
        if ("PAID".equals(link.get("status"))) {
            return ResponseEntity.badRequest().body(Map.of("error", "Payment link already paid"));
        }

        String mode = body != null && body.get("payment_mode") != null ? body.get("payment_mode") : "UPI";
        String ref = body != null && body.get("reference_no") != null ? body.get("reference_no") : "GW-" + token.substring(0, 8).toUpperCase();
        String paidAt = settleLinkPayment(link, mode, ref);
        return ResponseEntity.ok(Map.of("status", "PAID", "paid_at", paidAt, "reference_no", ref));
    }

    @PostMapping("/webhooks/payment")
    @Transactional
    public ResponseEntity<?> handleGatewayWebhook(
            @RequestHeader(value = "X-Webhook-Signature", required = false) String signature,
            @RequestBody String rawPayload
    ) throws Exception {
        if (webhookSecret == null || webhookSecret.isBlank()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "Payment webhook verification is not configured"));
        }
        if (signature == null || !verifyHmac(rawPayload, signature, webhookSecret)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid webhook HMAC signature"));
        }
        Map<String, Object> body = mapper.readValue(rawPayload, new TypeReference<>() {});
        String token = String.valueOf(body.getOrDefault("link_token", ""));
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM payment_links WHERE link_token = ?", token);
        if (rows.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Unknown payment link"));
        }
        Map<String, Object> link = rows.get(0);
        if (!"PAID".equals(link.get("status"))) {
            settleLinkPayment(link, "UPI", String.valueOf(body.getOrDefault("transaction_id", "WH-" + System.currentTimeMillis())));
        }
        return ResponseEntity.ok(Map.of("verified", true, "status", "reconciled"));
    }

    @GetMapping("/bank-transactions")
    public List<Map<String, Object>> listBankTx(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList("SELECT * FROM bank_transactions WHERE user_id = ? ORDER BY tx_date DESC, created_at DESC", userId);
    }

    @PostMapping("/bank-transactions/import")
    @Transactional
    public ResponseEntity<?> importBankStatement(
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody @NotEmpty List<@Valid BankTxRow> rows
    ) {
        String now = Instant.now().toString();
        for (BankTxRow r : rows) {
            jdbc.update(
                    """
                    INSERT INTO bank_transactions (id, user_id, tx_date, description, reference_no, tx_type, amount, reconciled, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, FALSE, ?)
                    """,
                    UUID.randomUUID().toString(), userId, r.tx_date(), r.description().trim(),
                    r.reference_no(), r.tx_type() != null ? r.tx_type().toUpperCase() : "CREDIT",
                    BillingSupportService.round2(r.amount()), now
            );
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("imported_count", rows.size()));
    }

    @PostMapping("/bank-transactions/auto-reconcile")
    @Transactional
    public Map<String, Object> autoReconcileBank(@RequestHeader("X-User-Id") String userId) {
        List<Map<String, Object>> openBank = jdbc.queryForList(
                "SELECT * FROM bank_transactions WHERE user_id = ? AND reconciled = FALSE AND tx_type = 'CREDIT'",
                userId
        );
        List<Invoice> openInvoices = invoiceRepo.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(i -> "SALES".equals(i.getDocType()) && i.getBalanceDue() > 0.01 && !"DRAFT".equals(i.getStatus()) && !"CANCELLED".equals(i.getStatus()))
                .toList();

        int matched = 0;
        for (Map<String, Object> tx : openBank) {
            double amt = ((Number) tx.get("amount")).doubleValue();
            String desc = (String.valueOf(tx.get("description")) + " " + String.valueOf(tx.get("reference_no"))).toLowerCase();
            Invoice hit = openInvoices.stream()
                    .filter(i -> i.getBalanceDue() > 0.01)
                    .filter(i -> desc.contains(i.getInvoiceNumber().toLowerCase()) || Math.abs(i.getBalanceDue() - amt) < 0.02)
                    .findFirst().orElse(null);

            if (hit != null) {
                double apply = BillingSupportService.round2(Math.min(amt, hit.getBalanceDue()));
                recordAllocatedPayment(userId, hit, apply, "BANK_TRANSFER",
                        tx.get("reference_no") != null ? String.valueOf(tx.get("reference_no")) : "BANK-RECON",
                        "Auto-reconciled from bank statement");
                jdbc.update(
                        "UPDATE bank_transactions SET reconciled = TRUE, matched_invoice_id = ?, matched_invoice_number = ? WHERE id = ?",
                        hit.getId(), hit.getInvoiceNumber(), tx.get("id")
                );
                matched++;
            }
        }
        return Map.of("matched_count", matched);
    }

    // ----------------------------------------------------------
    // EXPENSES & CATEGORIES
    // ----------------------------------------------------------
    @GetMapping("/expense-categories")
    public List<Map<String, Object>> listExpenseCategories(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList("SELECT * FROM expense_categories WHERE user_id = ? ORDER BY name ASC", userId);
    }

    @PostMapping("/expense-categories")
    public ResponseEntity<?> createExpenseCategory(@RequestHeader("X-User-Id") String userId, @RequestBody Map<String, String> body) {
        String name = body.getOrDefault("name", "").trim();
        if (name.isBlank()) return ResponseEntity.badRequest().body(Map.of("error", "Category name is required"));
        String id = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO expense_categories (id, user_id, name, description, created_at) VALUES (?, ?, ?, ?, ?)",
                id, userId, name, body.get("description"), Instant.now().toString());
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM expense_categories WHERE id = ?", id));
    }

    @GetMapping("/expenses")
    public List<Map<String, Object>> listExpenses(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList("SELECT * FROM expenses WHERE user_id = ? ORDER BY expense_date DESC, created_at DESC", userId);
    }

    @PostMapping("/expenses")
    @Transactional
    public ResponseEntity<?> createExpense(@RequestHeader("X-User-Id") String userId, @Valid @RequestBody ExpenseRequest body) {
        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        jdbc.update(
                """
                INSERT INTO expenses (id, user_id, category_id, category_name, title, vendor_name, amount, tax_amount,
                    payment_mode, reference_no, expense_date, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                id, userId, body.category_id(),
                body.category_name() != null && !body.category_name().isBlank() ? body.category_name().trim() : "General",
                body.title().trim(), body.vendor_name(), BillingSupportService.round2(body.amount()),
                BillingSupportService.round2(body.tax_amount() != null ? body.tax_amount() : 0.0),
                body.payment_mode() != null ? body.payment_mode() : "BANK_TRANSFER",
                body.reference_no(),
                body.expense_date() != null && !body.expense_date().isBlank() ? body.expense_date() : now.substring(0, 10),
                body.notes(), now
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM expenses WHERE id = ?", id));
    }

    @DeleteMapping("/expenses/{id}")
    public Map<String, Boolean> deleteExpense(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        int rows = jdbc.update("DELETE FROM expenses WHERE id = ? AND user_id = ?", id, userId);
        return Map.of("deleted", rows > 0);
    }

    // ----------------------------------------------------------
    // P&L, CASH FLOW, AR/AP AGEING, TAX SUMMARY, STATEMENTS & TALLY/ZOHO EXPORTS
    // ----------------------------------------------------------
    @GetMapping("/statements/financials")
    public Map<String, Object> getFinancialStatements(@RequestHeader("X-User-Id") String userId) {
        double salesRevenue = scalarDouble("SELECT COALESCE(SUM(total_amount), 0) FROM invoices WHERE user_id = ? AND doc_type = 'SALES' AND status NOT IN ('DRAFT','CANCELLED')", userId);
        if (salesRevenue == 0.0) {
            salesRevenue = scalarDouble("SELECT COALESCE(SUM(total), 0) FROM orders WHERE user_id = ? AND status = 'completed'", userId);
        }
        double purchaseBills = scalarDouble("SELECT COALESCE(SUM(total_amount), 0) FROM purchase_invoices WHERE user_id = ?", userId);
        double totalExpenses = scalarDouble("SELECT COALESCE(SUM(amount + tax_amount), 0) FROM expenses WHERE user_id = ?", userId);
        double grossProfit = BillingSupportService.round2(salesRevenue - purchaseBills);
        double netProfit = BillingSupportService.round2(grossProfit - totalExpenses);

        double cashInflow = scalarDouble("SELECT COALESCE(SUM(amount), 0) FROM payments WHERE user_id = ? AND payment_type <> 'REFUND' AND status <> 'REFUNDED'", userId);
        double supplierPaid = scalarDouble("SELECT COALESCE(SUM(paid_amount), 0) FROM purchase_invoices WHERE user_id = ?", userId);
        double cashOutflow = BillingSupportService.round2(supplierPaid + totalExpenses);

        // AR Ageing
        LocalDate today = LocalDate.now();
        Map<String, Double> arBuckets = new LinkedHashMap<>(Map.of("current", 0.0, "d_1_30", 0.0, "d_31_60", 0.0, "d_61_90", 0.0, "d_90_plus", 0.0));
        for (Invoice inv : invoiceRepo.findByUserIdOrderByCreatedAtDesc(userId)) {
            if (!"SALES".equals(inv.getDocType()) || "DRAFT".equals(inv.getStatus()) || "CANCELLED".equals(inv.getStatus()) || inv.getBalanceDue() <= 0.01) continue;
            long overdueDays = inv.getDueDate() != null && !inv.getDueDate().isBlank()
                    ? ChronoUnit.DAYS.between(LocalDate.parse(inv.getDueDate()), today) : 0;
            double due = inv.getBalanceDue();
            if (overdueDays <= 0) arBuckets.merge("current", due, Double::sum);
            else if (overdueDays <= 30) arBuckets.merge("d_1_30", due, Double::sum);
            else if (overdueDays <= 60) arBuckets.merge("d_31_60", due, Double::sum);
            else if (overdueDays <= 90) arBuckets.merge("d_61_90", due, Double::sum);
            else arBuckets.merge("d_90_plus", due, Double::sum);
        }

        // AP Ageing
        Map<String, Double> apBuckets = new LinkedHashMap<>(Map.of("current", 0.0, "d_1_30", 0.0, "d_31_60", 0.0, "d_61_90", 0.0, "d_90_plus", 0.0));
        for (Map<String, Object> pi : jdbc.queryForList("SELECT total_amount, paid_amount, due_date FROM purchase_invoices WHERE user_id = ? AND status <> 'PAID'", userId)) {
            double rem = Math.max(0.0, ((Number) pi.get("total_amount")).doubleValue() - ((Number) pi.get("paid_amount")).doubleValue());
            String dd = pi.get("due_date") != null ? String.valueOf(pi.get("due_date")) : "";
            long overdue = !dd.isBlank() ? ChronoUnit.DAYS.between(LocalDate.parse(dd), today) : 0;
            if (overdue <= 0) apBuckets.merge("current", rem, Double::sum);
            else if (overdue <= 30) apBuckets.merge("d_1_30", rem, Double::sum);
            else if (overdue <= 60) apBuckets.merge("d_31_60", rem, Double::sum);
            else if (overdue <= 90) apBuckets.merge("d_61_90", rem, Double::sum);
            else apBuckets.merge("d_90_plus", rem, Double::sum);
        }

        double outCgst = scalarDouble("SELECT COALESCE(SUM(cgst_amount), 0) FROM invoices WHERE user_id = ? AND doc_type = 'SALES' AND status NOT IN ('DRAFT','CANCELLED')", userId);
        double outSgst = scalarDouble("SELECT COALESCE(SUM(sgst_amount), 0) FROM invoices WHERE user_id = ? AND doc_type = 'SALES' AND status NOT IN ('DRAFT','CANCELLED')", userId);
        double outIgst = scalarDouble("SELECT COALESCE(SUM(igst_amount), 0) FROM invoices WHERE user_id = ? AND doc_type = 'SALES' AND status NOT IN ('DRAFT','CANCELLED')", userId);
        double inputTaxCredit = scalarDouble("SELECT COALESCE(SUM(tax_amount), 0) FROM purchase_invoices WHERE user_id = ?", userId)
                + scalarDouble("SELECT COALESCE(SUM(tax_amount), 0) FROM expenses WHERE user_id = ?", userId);
        double netGstPayable = BillingSupportService.round2(Math.max(0.0, (outCgst + outSgst + outIgst) - inputTaxCredit));

        return Map.of(
                "profit_and_loss", Map.of(
                        "sales_revenue", salesRevenue,
                        "purchase_cogs", purchaseBills,
                        "gross_profit", grossProfit,
                        "operating_expenses", totalExpenses,
                        "net_profit", netProfit
                ),
                "cash_flow", Map.of(
                        "cash_inflow", cashInflow,
                        "cash_outflow", cashOutflow,
                        "net_cash_flow", BillingSupportService.round2(cashInflow - cashOutflow)
                ),
                "ar_ageing", arBuckets,
                "ap_ageing", apBuckets,
                "tax_summary", Map.of(
                        "output_cgst", outCgst,
                        "output_sgst", outSgst,
                        "output_igst", outIgst,
                        "total_output_gst", BillingSupportService.round2(outCgst + outSgst + outIgst),
                        "input_tax_credit", BillingSupportService.round2(inputTaxCredit),
                        "net_gst_payable", netGstPayable
                )
        );
    }

    @GetMapping("/exports/tally")
    public ResponseEntity<String> exportTallyXml(@RequestHeader("X-User-Id") String userId) {
        List<Invoice> invs = invoiceRepo.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(i -> !"DRAFT".equals(i.getStatus()) && !"CANCELLED".equals(i.getStatus()))
                .toList();
        StringBuilder sb = new StringBuilder();
        sb.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC><REQUESTDATA>");
        for (Invoice i : invs) {
            sb.append("<TALLYMESSAGE><VOUCHER VCHTYPE=\"Sales\" ACTION=\"Create\">")
                    .append("<DATE>").append(i.getIssueDate().replace("-", "")).append("</DATE>")
                    .append("<VOUCHERNUMBER>").append(i.getInvoiceNumber()).append("</VOUCHERNUMBER>")
                    .append("<PARTYLEDGERNAME>").append(escapeXml(i.getCustomerName())).append("</PARTYLEDGERNAME>")
                    .append("<AMOUNT>").append(i.getTotalAmount()).append("</AMOUNT>")
                    .append("</VOUCHER></TALLYMESSAGE>");
        }
        sb.append("</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=futurekart-tally-vouchers.xml")
                .contentType(MediaType.APPLICATION_XML)
                .body(sb.toString());
    }

    @GetMapping("/exports/zoho")
    public ResponseEntity<String> exportZohoCsv(@RequestHeader("X-User-Id") String userId) {
        List<Invoice> invs = invoiceRepo.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(i -> !"DRAFT".equals(i.getStatus()))
                .toList();
        StringBuilder sb = new StringBuilder("Invoice Number,Invoice Date,Due Date,Customer Name,GSTIN,Supply Type,Subtotal,CGST,SGST,IGST,Total,Status\n");
        for (Invoice i : invs) {
            sb.append(String.format("\"%s\",%s,%s,\"%s\",\"%s\",%s,%.2f,%.2f,%.2f,%.2f,%.2f,%s\n",
                    i.getInvoiceNumber(), i.getIssueDate(), i.getDueDate() != null ? i.getDueDate() : "",
                    i.getCustomerName().replace("\"", "\"\""), i.getCustomerGstin() != null ? i.getCustomerGstin() : "",
                    i.getSupplyType(), i.getSubtotal(), i.getCgstAmount(), i.getSgstAmount(), i.getIgstAmount(),
                    i.getTotalAmount(), i.getStatus()));
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=futurekart-zoho-invoices.csv")
                .contentType(MediaType.TEXT_PLAIN)
                .body(sb.toString());
    }

    private String settleLinkPayment(Map<String, Object> link, String mode, String ref) {
        String now = Instant.now().toString();
        String userId = String.valueOf(link.get("user_id"));
        String invId = String.valueOf(link.get("invoice_id"));
        double amt = ((Number) link.get("amount")).doubleValue();

        Invoice inv = invoiceRepo.findByIdAndUserId(invId, userId)
                .orElseThrow(() -> new IllegalArgumentException("Linked invoice missing"));
        double apply = BillingSupportService.round2(Math.min(amt, inv.getBalanceDue() > 0 ? inv.getBalanceDue() : amt));
        recordAllocatedPayment(userId, inv, apply, mode, ref, "Online payment link settled");

        jdbc.update("UPDATE payment_links SET status = 'PAID', paid_at = ? WHERE id = ?", now, link.get("id"));
        return now;
    }

    private void recordAllocatedPayment(String userId, Invoice inv, double apply, String mode, String ref, String notes) {
        String now = Instant.now().toString();
        Payment p = new Payment();
        p.setId(UUID.randomUUID().toString());
        p.setUserId(userId);
        p.setReceiptNumber(billingSupport.nextDocumentNumber(userId, "RECEIPT", inv.getFinancialYear()));
        p.setPaymentType("RECEIPT");
        p.setCustomerId(inv.getCustomerId());
        p.setCustomerName(inv.getCustomerName());
        p.setPaymentMode(mode);
        p.setAmount(apply);
        p.setAllocatedAmount(apply);
        p.setUnallocatedAmount(0.0);
        p.setReferenceNo(ref);
        p.setPaymentDate(now.substring(0, 10));
        p.setNotes(notes);
        p.setStatus("COMPLETED");
        p.setCreatedAt(now);
        paymentRepo.saveAndFlush(p);

        PaymentAllocation pa = new PaymentAllocation();
        pa.setId(UUID.randomUUID().toString());
        pa.setUserId(userId);
        pa.setPaymentId(p.getId());
        pa.setInvoiceId(inv.getId());
        pa.setInvoiceNumber(inv.getInvoiceNumber());
        pa.setAmount(apply);
        pa.setCreatedAt(now);
        allocRepo.save(pa);

        inv.setPaidAmount(BillingSupportService.round2(inv.getPaidAmount() + apply));
        inv.setBalanceDue(BillingSupportService.round2(Math.max(0.0, inv.getTotalAmount() - inv.getPaidAmount())));
        inv.setStatus(inv.getBalanceDue() <= 0.01 ? "PAID" : "PARTIAL");
        inv.setLocked(true);
        inv.setUpdatedAt(now);
        invoiceRepo.save(inv);
        gstCalc.logAudit(userId, inv.getId(), "ONLINE_PAYMENT", "Settled ₹" + apply + " (" + ref + ")");
        billingSupport.postCustomerTransaction(userId, inv.getCustomerId(), "PAYMENT", apply, p.getReceiptNumber(), mode, notes);
    }

    private String buildUpiPayload(String userId, Invoice inv) {
        Map<String, Object> biz = billingSupport.fetchBusinessConfig(userId);
        String pa = String.valueOf(biz.getOrDefault("upi_id", "futurekart@upi"));
        if (pa.isBlank() || "null".equals(pa)) pa = "futurekart@upi";
        String pn = URLEncoder.encode(String.valueOf(biz.getOrDefault("company_name", "FutureKart")), StandardCharsets.UTF_8);
        String tn = URLEncoder.encode("Inv " + inv.getInvoiceNumber(), StandardCharsets.UTF_8);
        return String.format("upi://pay?pa=%s&pn=%s&am=%.2f&cu=INR&tn=%s", pa, pn, inv.getBalanceDue() > 0 ? inv.getBalanceDue() : inv.getTotalAmount(), tn);
    }

    private boolean verifyHmac(String data, String expectedHex, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String computed = HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        return computed.equalsIgnoreCase(expectedHex.trim());
    }

    private double scalarDouble(String sql, Object... args) {
        Double v = jdbc.queryForObject(sql, Double.class, args);
        return v != null ? BillingSupportService.round2(v) : 0.0;
    }

    private String escapeXml(String s) {
        return s == null ? "" : s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
}
