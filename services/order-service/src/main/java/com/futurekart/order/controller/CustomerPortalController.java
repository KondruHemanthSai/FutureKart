package com.futurekart.order.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/portal")
public class CustomerPortalController {

    private final JdbcTemplate jdbc;
    public CustomerPortalController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/me/summary")
    public Map<String, Object> mySummary(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader("X-Actor-Id") String actorId
    ) {
        var customer = customer(tenantId, actorId);
        String custId = (String) customer.get("id");
        var invoices = jdbc.queryForList("""
                SELECT id, invoice_number, issue_date, total_amount, balance_due, status FROM invoices
                WHERE user_id = ? AND customer_id = ? AND status <> 'DRAFT' ORDER BY issue_date DESC
                """, tenantId, custId);
        var orders = jdbc.queryForList("""
                SELECT id, order_number, status, shipment_status, total FROM orders
                WHERE user_id = ? AND customer_id = ? ORDER BY created_at DESC
                """, tenantId, custId);
        var payments = jdbc.queryForList("""
                SELECT id, receipt_number, payment_date, payment_mode, amount, status FROM payments
                WHERE user_id = ? AND customer_id = ? ORDER BY payment_date DESC
                """, tenantId, custId);
        var shipments = jdbc.queryForList("""
                SELECT s.id, s.tracking_number, s.delivery_address, s.status FROM shipments s
                JOIN orders o ON o.id = s.order_id AND o.user_id = s.user_id
                WHERE s.user_id = ? AND o.customer_id = ? ORDER BY s.created_at DESC
                """, tenantId, custId);
        var totalOutstanding = jdbc.queryForObject("""
                SELECT COALESCE(SUM(balance_due), 0) FROM invoices WHERE user_id = ? AND customer_id = ?
                    AND status NOT IN ('DRAFT', 'CANCELLED') AND doc_type IN ('SALES', 'DEBIT_NOTE')
                """, java.math.BigDecimal.class, tenantId, custId);

        return Map.of(
                "customer", customer,
                "outstanding_balance", totalOutstanding,
                "invoices", invoices,
                "orders", orders,
                "payments", payments,
                "shipments", shipments
        );
    }

    @GetMapping("/me/invoices/{invoiceId}")
    public Map<String, Object> myInvoice(
            @PathVariable String invoiceId,
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader("X-Actor-Id") String actorId
    ) {
        var customer = customer(tenantId, actorId);
        var invoices = jdbc.queryForList("""
                SELECT invoice_number, issue_date, due_date, customer_name, total_amount, tax_amount, balance_due, status
                FROM invoices WHERE user_id = ? AND customer_id = ? AND id = ? AND status <> 'DRAFT'
                """, tenantId, customer.get("id"), invoiceId);
        if (invoices.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Invoice not found");
        var items = jdbc.queryForList("""
                SELECT product_name, quantity, unit_price, tax_rate, line_total FROM invoice_items WHERE invoice_id = ?
                """, invoiceId);
        if (items.isEmpty()) throw new ResponseStatusException(HttpStatus.CONFLICT, "Invoice requires reconciliation. Contact the seller.");
        return Map.of("invoice", invoices.getFirst(), "items", items);
    }

    // ----------------------------------------------------------
    // RETURN REQUESTS, SUPPORT TICKETS & DELIVERY FEEDBACK
    // ----------------------------------------------------------
    @GetMapping("/returns")
    public List<Map<String, Object>> listReturns(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader("X-Actor-Id") String actorId,
            @RequestHeader(value = "X-User-Role", defaultValue = "ADMIN") String role
    ) {
        if ("CUSTOMER".equalsIgnoreCase(role)) {
            return jdbc.queryForList("SELECT * FROM customer_return_requests WHERE user_id = ? AND customer_id = ? ORDER BY created_at DESC", tenantId, customer(tenantId, actorId).get("id"));
        }
        return jdbc.queryForList("SELECT * FROM customer_return_requests WHERE user_id = ? ORDER BY created_at DESC", tenantId);
    }

    @PostMapping("/returns")
    public ResponseEntity<?> submitReturn(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader("X-Actor-Id") String actorId,
            @RequestBody Map<String, Object> body
    ) {
        String reason = String.valueOf(body.getOrDefault("reason", "")).trim();
        if (reason.isBlank()) return ResponseEntity.badRequest().body(Map.of("error", "Return reason required"));
        String id = UUID.randomUUID().toString();
        var customer = customer(tenantId, actorId);
        var orders = jdbc.queryForList("""
                SELECT id, order_number, invoice_id FROM orders WHERE user_id = ? AND customer_id = ? AND id = ?
                """, tenantId, customer.get("id"), Objects.toString(body.get("order_id"), ""));
        if (orders.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found");
        var order = orders.getFirst();
        jdbc.update(
                """
                INSERT INTO customer_return_requests (id, user_id, customer_id, customer_name, order_id, order_number, invoice_id, reason, status, refund_amount, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
                """,
                id, tenantId, customer.get("id"), customer.get("name"),
                order.get("id"), order.get("order_number"), order.get("invoice_id"), reason, 0.0,
                Instant.now().toString()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM customer_return_requests WHERE id = ?", id));
    }

    @PatchMapping("/returns/{id}/decide")
    @Transactional
    public Map<String, Object> decideReturn(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String tenantId,
            @RequestBody Map<String, String> body
    ) {
        String status = body.getOrDefault("status", "").toUpperCase(Locale.ROOT);
        if (!Set.of("APPROVED", "REJECTED").contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select Approve or Reject");
        }
        int updated = jdbc.update(
                "UPDATE customer_return_requests SET status = ?, resolution_notes = ? WHERE id = ? AND user_id = ? AND status = 'PENDING'",
                status, body.get("resolution_notes"), id, tenantId
        );
        if (updated == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Pending return request not found");
        return jdbc.queryForMap("SELECT * FROM customer_return_requests WHERE id = ? AND user_id = ?", id, tenantId);
    }

    @GetMapping("/tickets")
    public List<Map<String, Object>> listTickets(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader("X-Actor-Id") String actorId,
            @RequestHeader(value = "X-User-Role", defaultValue = "ADMIN") String role
    ) {
        if ("CUSTOMER".equalsIgnoreCase(role)) {
            return jdbc.queryForList("SELECT * FROM customer_support_tickets WHERE user_id = ? AND customer_id = ? ORDER BY created_at DESC", tenantId, customer(tenantId, actorId).get("id"));
        }
        return jdbc.queryForList("SELECT * FROM customer_support_tickets WHERE user_id = ? ORDER BY created_at DESC", tenantId);
    }

    @PostMapping("/tickets")
    public ResponseEntity<?> submitTicket(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader("X-Actor-Id") String actorId,
            @RequestBody Map<String, String> body
    ) {
        String subject = body.getOrDefault("subject", "").trim();
        String message = body.getOrDefault("message", "").trim();
        if (subject.isBlank() || message.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Subject and message required"));
        }
        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        var customer = customer(tenantId, actorId);
        jdbc.update(
                """
                INSERT INTO customer_support_tickets (id, user_id, customer_id, customer_name, subject, category, priority, message, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)
                """,
                id, tenantId, customer.get("id"), customer.get("name"),
                subject, body.getOrDefault("category", "ORDER_ISSUE").toUpperCase(),
                body.getOrDefault("priority", "MEDIUM").toUpperCase(), message, now, now
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM customer_support_tickets WHERE id = ?", id));
    }

    @PatchMapping("/tickets/{id}/reply")
    @Transactional
    public Map<String, Object> replyTicket(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String tenantId,
            @RequestBody Map<String, String> body
    ) {
        int updated = jdbc.update(
                "UPDATE customer_support_tickets SET staff_reply = ?, status = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                body.get("staff_reply"), body.getOrDefault("status", "RESOLVED").toUpperCase(), Instant.now().toString(), id, tenantId
        );
        if (updated == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Support ticket not found");
        return jdbc.queryForMap("SELECT * FROM customer_support_tickets WHERE id = ? AND user_id = ?", id, tenantId);
    }

    @GetMapping("/feedback")
    public List<Map<String, Object>> listFeedback(@RequestHeader("X-User-Id") String tenantId,
                                                  @RequestHeader("X-Actor-Id") String actorId) {
        return jdbc.queryForList("SELECT * FROM delivery_feedback WHERE user_id = ? AND customer_id = ? ORDER BY created_at DESC",
                tenantId, customer(tenantId, actorId).get("id"));
    }

    @PostMapping("/feedback")
    @Transactional
    public ResponseEntity<?> submitFeedback(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader("X-Actor-Id") String actorId,
            @RequestBody Map<String, Object> body
    ) {
        int rating = Math.max(1, Math.min(5, ((Number) body.getOrDefault("rating", 5)).intValue()));
        var customer = customer(tenantId, actorId);
        var shipments = jdbc.queryForList("""
                SELECT s.id, s.tracking_number FROM shipments s JOIN orders o ON o.id = s.order_id AND o.user_id = s.user_id
                WHERE s.user_id = ? AND o.customer_id = ? AND s.id = ? AND s.status = 'DELIVERED' FOR UPDATE
                """, tenantId, customer.get("id"), Objects.toString(body.get("shipment_id"), ""));
        if (shipments.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivered shipment not found");
        var shipment = shipments.getFirst();
        if (Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM delivery_feedback WHERE user_id = ? AND customer_id = ? AND shipment_id = ?)
                """, Boolean.class, tenantId, customer.get("id"), shipment.get("id")))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "You already rated this shipment");
        }
        String id = UUID.randomUUID().toString();
        jdbc.update(
                """
                INSERT INTO delivery_feedback (id, user_id, customer_id, customer_name, shipment_id, tracking_number, rating, comment, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                id, tenantId, customer.get("id"), customer.get("name"), shipment.get("id"), shipment.get("tracking_number"),
                rating, body.get("comment") != null ? String.valueOf(body.get("comment")) : "", Instant.now().toString()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM delivery_feedback WHERE id = ?", id));
    }

    private Map<String, Object> customer(String tenant, String actor) {
        var rows = jdbc.queryForList("""
                SELECT c.id, c.name FROM customer_portal_accounts p
                JOIN customers c ON c.id = p.customer_id AND c.user_id = p.tenant_id
                JOIN demo_users u ON u.id = p.account_id AND u.tenant_id = p.tenant_id
                WHERE p.tenant_id = ? AND p.account_id = ? AND u.role = 'CUSTOMER' AND u.is_active = 1
                """, tenant, actor);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This customer portal account is inactive or unlinked");
        return rows.getFirst();
    }
}
