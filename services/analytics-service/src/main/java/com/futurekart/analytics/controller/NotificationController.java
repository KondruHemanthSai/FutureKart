package com.futurekart.analytics.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final JdbcTemplate jdbc;

    public NotificationController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ----------------------------------------------------------
    // TEMPLATES & PREFERENCES
    // ----------------------------------------------------------
    @GetMapping("/templates")
    public List<Map<String, Object>> listTemplates(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList("SELECT * FROM notification_templates WHERE user_id = ? ORDER BY created_at DESC", userId);
    }

    @PostMapping("/templates")
    public ResponseEntity<?> createTemplate(@RequestHeader("X-User-Id") String userId, @RequestBody Map<String, String> body) {
        String code = body.getOrDefault("template_code", "").trim().toUpperCase();
        String subject = body.getOrDefault("subject", "").trim();
        String bodyTpl = body.getOrDefault("body_template", "").trim();
        if (code.isBlank() || subject.isBlank() || bodyTpl.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "template_code, subject, and body_template required"));
        }
        String id = UUID.randomUUID().toString();
        jdbc.update(
                """
                INSERT INTO notification_templates (id, user_id, template_code, channel, subject, body_template, is_active, created_at)
                VALUES (?, ?, ?, ?, ?, ?, TRUE, ?)
                """,
                id, userId, code, body.getOrDefault("channel", "EMAIL").toUpperCase(), subject, bodyTpl, Instant.now().toString()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM notification_templates WHERE id = ?", id));
    }

    @DeleteMapping("/templates/{id}")
    public Map<String, Boolean> deleteTemplate(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        return Map.of("deleted", jdbc.update("DELETE FROM notification_templates WHERE id = ? AND user_id = ?", id, userId) > 0);
    }

    @GetMapping("/preferences")
    public Map<String, Object> getPreferences(@RequestHeader("X-User-Id") String userId) {
        ensurePreferences(userId);
        return jdbc.queryForMap("SELECT * FROM notification_preferences WHERE user_id = ?", userId);
    }

    @PutMapping("/preferences")
    public Map<String, Object> updatePreferences(@RequestHeader("X-User-Id") String userId, @RequestBody Map<String, Object> body) {
        ensurePreferences(userId);
        jdbc.update(
                """
                UPDATE notification_preferences SET
                    email_enabled = ?, sms_enabled = ?, whatsapp_enabled = ?, in_app_enabled = ?,
                    event_invoice_created = ?, event_payment_confirmed = ?, event_overdue_reminder = ?,
                    event_order_confirmed = ?, event_shipment_status = ?, event_delivery_delay = ?,
                    event_low_stock = ?, updated_at = ?
                WHERE user_id = ?
                """,
                bool(body.get("email_enabled"), true), bool(body.get("sms_enabled"), true),
                bool(body.get("whatsapp_enabled"), true), bool(body.get("in_app_enabled"), true),
                bool(body.get("event_invoice_created"), true), bool(body.get("event_payment_confirmed"), true),
                bool(body.get("event_overdue_reminder"), true), bool(body.get("event_order_confirmed"), true),
                bool(body.get("event_shipment_status"), true), bool(body.get("event_delivery_delay"), true),
                bool(body.get("event_low_stock"), true), Instant.now().toString(), userId
        );
        return jdbc.queryForMap("SELECT * FROM notification_preferences WHERE user_id = ?", userId);
    }

    // ----------------------------------------------------------
    // DELIVERY HISTORY, SEND, IN-APP READ & RETRY ENGINE
    // ----------------------------------------------------------
    @GetMapping
    public Map<String, Object> listNotifications(
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "channel", required = false) String channel
    ) {
        List<Map<String, Object>> items = (channel != null && !channel.isBlank() && !"all".equalsIgnoreCase(channel))
                ? jdbc.queryForList("SELECT * FROM notifications WHERE user_id = ? AND channel = ? ORDER BY created_at DESC LIMIT 100", userId, channel.toUpperCase())
                : jdbc.queryForList("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100", userId);
        Integer unread = jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = FALSE", Integer.class, userId);
        return Map.of("notifications", items, "unread_count", unread != null ? unread : 0);
    }

    @PostMapping("/send")
    @Transactional
    public ResponseEntity<?> sendNotification(@RequestHeader("X-User-Id") String userId, @RequestBody Map<String, Object> body) {
        ensurePreferences(userId);
        Map<String, Object> prefs = jdbc.queryForMap("SELECT * FROM notification_preferences WHERE user_id = ?", userId);

        String channel = String.valueOf(body.getOrDefault("channel", "IN_APP")).trim().toUpperCase();
        if (!"IN_APP".equals(channel)) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "External messaging requires a verified provider. Use in-app notifications."));
        }
        String eventType = String.valueOf(body.getOrDefault("event_type", "CUSTOM")).trim().toUpperCase();
        String recipient = String.valueOf(body.getOrDefault("recipient", "In-App User")).trim();
        String title = String.valueOf(body.getOrDefault("title", "Notification"));
        String message = String.valueOf(body.getOrDefault("message", ""));

        if (body.get("template_code") != null && !String.valueOf(body.get("template_code")).isBlank()) {
            List<Map<String, Object>> tpls = jdbc.queryForList(
                    "SELECT * FROM notification_templates WHERE user_id = ? AND template_code = ? AND is_active = TRUE LIMIT 1",
                    userId, String.valueOf(body.get("template_code")).trim().toUpperCase()
            );
            if (!tpls.isEmpty()) {
                title = String.valueOf(tpls.get(0).get("subject"));
                message = String.valueOf(tpls.get(0).get("body_template"));
                @SuppressWarnings("unchecked")
                Map<String, Object> vars = (Map<String, Object>) body.getOrDefault("variables", Map.of());
                for (Map.Entry<String, Object> entry : vars.entrySet()) {
                    title = title.replace("{{" + entry.getKey() + "}}", String.valueOf(entry.getValue()));
                    message = message.replace("{{" + entry.getKey() + "}}", String.valueOf(entry.getValue()));
                }
            }
        }

        if (!isChannelEnabled(prefs, channel)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Channel " + channel + " is disabled in notification preferences"));
        }

        boolean simulateFail = Boolean.parseBoolean(String.valueOf(body.getOrDefault("simulate_failure", false)))
                || recipient.toLowerCase().startsWith("fail:");

        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        String status = simulateFail ? "FAILED" : "SENT";
        String err = simulateFail ? "Simulated gateway timeout for retry test" : null;

        jdbc.update(
                """
                INSERT INTO notifications (id, user_id, channel, event_type, recipient, title, message, status,
                    retry_count, max_retries, error_message, entity_type, entity_id, is_read, created_at, sent_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 3, ?, ?, ?, FALSE, ?, ?)
                """,
                id, userId, channel, eventType, recipient, title, message, status, err,
                body.get("entity_type") != null ? String.valueOf(body.get("entity_type")) : null,
                body.get("entity_id") != null ? String.valueOf(body.get("entity_id")) : null,
                now, simulateFail ? null : now
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM notifications WHERE id = ?", id));
    }

    @PatchMapping("/{id}/read")
    public ResponseEntity<?> markRead(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        jdbc.update("UPDATE notifications SET is_read = TRUE WHERE id = ? AND user_id = ?", id, userId);
        var rows = jdbc.queryForList("SELECT * FROM notifications WHERE id = ? AND user_id = ?", id, userId);
        return rows.isEmpty() ? ResponseEntity.notFound().build() : ResponseEntity.ok(rows.getFirst());
    }

    @PostMapping("/mark-all-read")
    public Map<String, Object> markAllRead(@RequestHeader("X-User-Id") String userId) {
        int count = jdbc.update("UPDATE notifications SET is_read = TRUE WHERE user_id = ? AND is_read = FALSE", userId);
        return Map.of("marked_count", count);
    }

    @PostMapping("/{id}/retry")
    @Transactional
    public ResponseEntity<?> retryNotification(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        var matches = jdbc.queryForList("SELECT * FROM notifications WHERE id = ? AND user_id = ? FOR UPDATE", id, userId);
        if (matches.isEmpty()) return ResponseEntity.notFound().build();
        Map<String, Object> n = matches.getFirst();
        if (!"IN_APP".equals(n.get("channel"))) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "External messaging requires a verified provider"));
        }
        int retries = ((Number) n.get("retry_count")).intValue();
        int max = ((Number) n.get("max_retries")).intValue();
        if (retries >= max) {
            return ResponseEntity.badRequest().body(Map.of("error", "Max retries exceeded"));
        }
        String now = Instant.now().toString();
        jdbc.update(
                "UPDATE notifications SET status = 'SENT', retry_count = retry_count + 1, error_message = NULL, sent_at = ? WHERE id = ? AND user_id = ?",
                now, id, userId
        );
        return ResponseEntity.ok(jdbc.queryForMap("SELECT * FROM notifications WHERE id = ? AND user_id = ?", id, userId));
    }

    @PostMapping("/run-automations")
    @Transactional
    public Map<String, Object> runAutomationChecks(@RequestHeader("X-User-Id") String userId) {
        return runAutomationsForUser(userId);
    }

    @Scheduled(fixedDelay = 300000)
    public void scheduledAutomations() {
        try {
            List<String> userIds = jdbc.queryForList("SELECT DISTINCT user_id FROM products", String.class);
            for (String uid : userIds) {
                runAutomationsForUser(uid);
            }
        } catch (Exception ignored) {
        }
    }

    private Map<String, Object> runAutomationsForUser(String userId) {
        ensurePreferences(userId);
        Map<String, Object> prefs = jdbc.queryForMap("SELECT * FROM notification_preferences WHERE user_id = ?", userId);
        String today = LocalDate.now().toString();
        String now = Instant.now().toString();
        int overdueSent = 0, lowStockSent = 0, delaySent = 0, retried = 0;

        if (bool(prefs.get("event_overdue_reminder"), true)) {
            List<Map<String, Object>> overdue = jdbc.queryForList(
                    "SELECT id, invoice_number, customer_name, balance_due, due_date FROM invoices WHERE user_id = ? AND status NOT IN ('DRAFT','CANCELLED','PAID') AND balance_due > 0.01 AND due_date < ? LIMIT 15",
                    userId, today
            );
            for (Map<String, Object> inv : overdue) {
                insertAuto(userId, "EMAIL", "OVERDUE_REMINDER", String.valueOf(inv.get("customer_name")),
                        "Payment Reminder: Invoice " + inv.get("invoice_number"),
                        "Invoice " + inv.get("invoice_number") + " has overdue balance ₹" + inv.get("balance_due"),
                        "INVOICE", String.valueOf(inv.get("id")), now);
                overdueSent++;
            }
        }

        if (bool(prefs.get("event_low_stock"), true)) {
            List<Map<String, Object>> low = jdbc.queryForList(
                    "SELECT id, name, sku, stock_quantity, low_stock_threshold FROM products WHERE user_id = ? AND is_archived = FALSE AND item_type <> 'service' AND stock_quantity <= low_stock_threshold LIMIT 15",
                    userId
            );
            for (Map<String, Object> p : low) {
                insertAuto(userId, "IN_APP", "LOW_STOCK", "Warehouse Manager",
                        "Low Stock Alert: " + p.get("name"),
                        p.get("name") + " (" + p.get("sku") + ") is at " + p.get("stock_quantity") + " units (threshold " + p.get("low_stock_threshold") + ")",
                        "PRODUCT", String.valueOf(p.get("id")), now);
                lowStockSent++;
            }
        }

        if (bool(prefs.get("event_delivery_delay"), true)) {
            List<Map<String, Object>> delayed = jdbc.queryForList(
                    "SELECT id, tracking_number, customer_name, estimated_delivery_date FROM shipments WHERE user_id = ? AND status NOT IN ('DELIVERED','CANCELLED','RTO_DELIVERED') AND estimated_delivery_date IS NOT NULL AND estimated_delivery_date < ? LIMIT 15",
                    userId, today
            );
            for (Map<String, Object> sh : delayed) {
                insertAuto(userId, "WHATSAPP", "DELIVERY_DELAY", String.valueOf(sh.get("customer_name")),
                        "Shipment Delay Notice: " + sh.get("tracking_number"),
                        "Shipment " + sh.get("tracking_number") + " is delayed beyond ETA " + sh.get("estimated_delivery_date"),
                        "SHIPMENT", String.valueOf(sh.get("id")), now);
                delaySent++;
            }
        }

        retried = jdbc.update(
                "UPDATE notifications SET status = 'SENT', retry_count = retry_count + 1, error_message = NULL, sent_at = ? WHERE user_id = ? AND status = 'FAILED' AND retry_count < max_retries AND recipient NOT LIKE 'fail:%'",
                now, userId
        );

        return Map.of(
                "overdue_reminders", overdueSent,
                "low_stock_alerts", lowStockSent,
                "delivery_delay_alerts", delaySent,
                "auto_retried", retried
        );
    }

    private void insertAuto(String userId, String channel, String event, String recipient, String title, String msg, String entityType, String entityId, String now) {
        jdbc.update(
                """
                INSERT INTO notifications (id, user_id, channel, event_type, recipient, title, message, status,
                    retry_count, max_retries, entity_type, entity_id, is_read, created_at, sent_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'SENT', 0, 3, ?, ?, FALSE, ?, ?)
                """,
                UUID.randomUUID().toString(), userId, channel, event, recipient, title, msg, entityType, entityId, now, now
        );
    }

    private void ensurePreferences(String userId) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM notification_preferences WHERE user_id = ?", Integer.class, userId);
        if (count == null || count == 0) {
            jdbc.update("INSERT INTO notification_preferences (user_id, updated_at) VALUES (?, ?)", userId, Instant.now().toString());
        }
    }

    private boolean isChannelEnabled(Map<String, Object> prefs, String channel) {
        return switch (channel) {
            case "EMAIL" -> bool(prefs.get("email_enabled"), true);
            case "SMS" -> bool(prefs.get("sms_enabled"), true);
            case "WHATSAPP" -> bool(prefs.get("whatsapp_enabled"), true);
            default -> bool(prefs.get("in_app_enabled"), true);
        };
    }

    private boolean bool(Object val, boolean def) {
        if (val == null) return def;
        if (val instanceof Boolean b) return b;
        return Boolean.parseBoolean(String.valueOf(val));
    }
}
