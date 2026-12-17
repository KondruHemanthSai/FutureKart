package com.futurekart.analytics.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/productivity")
public class ProductivityController {

    private final JdbcTemplate jdbc;

    public ProductivityController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ----------------------------------------------------------
    // GLOBAL APPLICATION SEARCH
    // ----------------------------------------------------------
    @GetMapping("/search")
    public Map<String, Object> globalSearch(
            @RequestHeader("X-User-Id") String userId,
            @RequestParam("q") String query
    ) {
        String like = "%" + query.trim() + "%";
        if (query.isBlank()) return Map.of("results", List.of());

        List<Map<String, Object>> hits = new ArrayList<>();
        jdbc.queryForList(
                "SELECT id, name AS title, sku AS subtitle FROM products WHERE user_id = ? AND is_archived = FALSE AND (name LIKE ? OR sku LIKE ? OR barcode LIKE ?) LIMIT 6",
                userId, like, like, like
        ).forEach(r -> hits.add(item("product", "/inventory", r)));

        jdbc.queryForList(
                "SELECT id, name AS title, COALESCE(phone, email, '') AS subtitle FROM customers WHERE user_id = ? AND is_archived = FALSE AND (name LIKE ? OR phone LIKE ? OR gstin LIKE ?) LIMIT 6",
                userId, like, like, like
        ).forEach(r -> hits.add(item("customer", "/customers", r)));

        jdbc.queryForList(
                "SELECT id, name AS title, COALESCE(phone, gstin, '') AS subtitle FROM suppliers WHERE user_id = ? AND is_archived = FALSE AND (name LIKE ? OR phone LIKE ?) LIMIT 5",
                userId, like, like
        ).forEach(r -> hits.add(item("supplier", "/suppliers", r)));

        jdbc.queryForList(
                "SELECT id, invoice_number AS title, CONCAT(customer_name, ' • ₹', total_amount) AS subtitle FROM invoices WHERE user_id = ? AND (invoice_number LIKE ? OR customer_name LIKE ?) LIMIT 6",
                userId, like, like
        ).forEach(r -> hits.add(item("invoice", "/invoices", r)));

        jdbc.queryForList(
                "SELECT id, CONCAT('Order #', order_number) AS title, CONCAT(COALESCE(customer_name,'Walk-in'), ' • ', status) AS subtitle FROM orders WHERE user_id = ? AND (CAST(order_number AS CHAR) LIKE ? OR customer_name LIKE ?) LIMIT 5",
                userId, like, like
        ).forEach(r -> hits.add(item("order", "/orders", r)));

        jdbc.queryForList(
                "SELECT id, tracking_number AS title, CONCAT(customer_name, ' • ', status) AS subtitle FROM shipments WHERE user_id = ? AND (tracking_number LIKE ? OR customer_name LIKE ?) LIMIT 5",
                userId, like, like
        ).forEach(r -> hits.add(item("shipment", "/logistics", r)));

        return Map.of("query", query, "results", hits);
    }

    // ----------------------------------------------------------
    // SAVED FILTERS
    // ----------------------------------------------------------
    @GetMapping("/saved-filters")
    public List<Map<String, Object>> listFilters(
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "module", required = false) String module
    ) {
        if (module != null && !module.isBlank()) {
            return jdbc.queryForList("SELECT * FROM saved_filters WHERE user_id = ? AND module_name = ? ORDER BY created_at DESC", userId, module);
        }
        return jdbc.queryForList("SELECT * FROM saved_filters WHERE user_id = ? ORDER BY created_at DESC", userId);
    }

    @PostMapping("/saved-filters")
    public ResponseEntity<?> saveFilter(@RequestHeader("X-User-Id") String userId, @RequestBody Map<String, String> body) {
        String id = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO saved_filters (id, user_id, module_name, filter_name, filter_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                id, userId, body.getOrDefault("module_name", "general"), body.getOrDefault("filter_name", "Saved View"),
                body.getOrDefault("filter_json", "{}"), Instant.now().toString());
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM saved_filters WHERE id = ?", id));
    }

    @DeleteMapping("/saved-filters/{id}")
    public Map<String, Boolean> deleteFilter(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        return Map.of("deleted", jdbc.update("DELETE FROM saved_filters WHERE id = ? AND user_id = ?", id, userId) > 0);
    }

    // ----------------------------------------------------------
    // CUSTOM FIELDS
    // ----------------------------------------------------------
    @GetMapping("/custom-fields")
    public List<Map<String, Object>> listCustomFields(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList("SELECT * FROM custom_fields WHERE user_id = ? ORDER BY entity_type ASC, field_label ASC", userId);
    }

    @PostMapping("/custom-fields")
    public ResponseEntity<?> createCustomField(@RequestHeader("X-User-Id") String userId, @RequestBody Map<String, String> body) {
        String id = UUID.randomUUID().toString();
        String label = body.getOrDefault("field_label", "").trim();
        if (label.isBlank()) return ResponseEntity.badRequest().body(Map.of("error", "field_label required"));
        String key = body.getOrDefault("field_key", label.toLowerCase().replaceAll("[^a-z0-9]+", "_"));
        jdbc.update("INSERT INTO custom_fields (id, user_id, entity_type, field_key, field_label, field_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                id, userId, body.getOrDefault("entity_type", "PRODUCT").toUpperCase(), key, label,
                body.getOrDefault("field_type", "TEXT").toUpperCase(), Instant.now().toString());
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM custom_fields WHERE id = ?", id));
    }

    // ----------------------------------------------------------
    // INTERNAL NOTES & DOCUMENT ATTACHMENTS
    // ----------------------------------------------------------
    @GetMapping("/notes")
    public List<Map<String, Object>> listNotes(
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "entityType", required = false) String entityType,
            @RequestParam(value = "entityId", required = false) String entityId
    ) {
        if (entityType != null && entityId != null && !entityId.isBlank()) {
            return jdbc.queryForList(
                    "SELECT * FROM record_notes_attachments WHERE user_id = ? AND entity_type = ? AND entity_id = ? ORDER BY created_at DESC",
                    userId, entityType.toUpperCase(), entityId
            );
        }
        return jdbc.queryForList("SELECT * FROM record_notes_attachments WHERE user_id = ? ORDER BY created_at DESC LIMIT 100", userId);
    }

    @PostMapping("/notes")
    public ResponseEntity<?> addNoteOrAttachment(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Email", defaultValue = "Team Member") String actorEmail,
            @RequestBody Map<String, String> body
    ) {
        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        String kind = body.getOrDefault("entry_kind", "NOTE").toUpperCase();
        String entityType = body.getOrDefault("entity_type", "GENERAL").toUpperCase();
        String entityId = body.getOrDefault("entity_id", "GENERAL");
        jdbc.update(
                "INSERT INTO record_notes_attachments (id, user_id, entity_type, entity_id, entry_kind, title, content_or_data, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                id, userId, entityType, entityId, kind, body.get("title"), body.getOrDefault("content_or_data", ""), actorEmail, now
        );
        jdbc.update(
                "INSERT INTO activity_logs (id, user_id, actor_email, module_name, action, entity_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                UUID.randomUUID().toString(), userId, actorEmail, entityType, "ADDED_" + kind, entityId,
                (body.get("title") != null ? body.get("title") : kind) + " added on " + entityType, now
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM record_notes_attachments WHERE id = ?", id));
    }

    // ----------------------------------------------------------
    // ACTIVITY TIMELINE
    // ----------------------------------------------------------
    @GetMapping("/activity")
    public List<Map<String, Object>> activityTimeline(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList(
                """
                SELECT action, summary, module_name, actor_email, created_at FROM activity_logs WHERE user_id = ?
                UNION ALL
                SELECT movement_type AS action, CONCAT('Stock Δ ', quantity_delta, ' (', COALESCE(notes, ''), ')') AS summary,
                       'INVENTORY' AS module_name, 'system' AS actor_email, created_at
                FROM stock_movements WHERE user_id = ?
                UNION ALL
                SELECT action, details AS summary, 'INVOICE' AS module_name, 'system' AS actor_email, created_at
                FROM invoice_audit_logs WHERE user_id = ?
                ORDER BY created_at DESC
                LIMIT 60
                """,
                userId, userId, userId
        );
    }

    private Map<String, Object> item(String kind, String route, Map<String, Object> row) {
        return Map.of(
                "kind", kind,
                "route", route,
                "id", row.get("id"),
                "title", row.get("title"),
                "subtitle", row.get("subtitle")
        );
    }

    // ----------------------------------------------------------
    // BULK OPERATIONS, CSV IMPORT VALIDATION & CUSTOM DOC NUMBERING
    // ----------------------------------------------------------
    @PostMapping("/bulk-ops")
    public ResponseEntity<?> executeBulkOperation(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Email", defaultValue = "Admin") String actor,
            @RequestBody Map<String, Object> body
    ) {
        String entity = String.valueOf(body.getOrDefault("entity", "PRODUCT")).toUpperCase();
        String op = String.valueOf(body.getOrDefault("operation", "")).toUpperCase();
        @SuppressWarnings("unchecked")
        List<String> ids = (List<String>) body.getOrDefault("ids", List.of());
        if (ids.isEmpty()) return ResponseEntity.badRequest().body(Map.of("error", "Select at least one record"));

        String placeholders = String.join(",", Collections.nCopies(ids.size(), "?"));
        List<Object> params = new ArrayList<>();
        int updated = 0;

        if ("PRODUCT".equals(entity)) {
            if ("ARCHIVE".equals(op) || "UNARCHIVE".equals(op)) {
                boolean arch = "ARCHIVE".equals(op);
                params.add(arch);
                params.add(userId);
                params.addAll(ids);
                updated = jdbc.update("UPDATE products SET is_archived = ? WHERE user_id = ? AND id IN (" + placeholders + ")", params.toArray());
            } else if ("ADJUST_PRICE_PCT".equals(op)) {
                double pct = body.get("value") != null ? ((Number) body.get("value")).doubleValue() : 0.0;
                double factor = 1.0 + (pct / 100.0);
                params.add(factor);
                params.add(userId);
                params.addAll(ids);
                updated = jdbc.update("UPDATE products SET selling_price = ROUND(selling_price * ?, 2) WHERE user_id = ? AND id IN (" + placeholders + ")", params.toArray());
            } else if ("SET_TAX_RATE".equals(op)) {
                double rate = body.get("value") != null ? ((Number) body.get("value")).doubleValue() : 5.0;
                params.add(rate);
                params.add(userId);
                params.addAll(ids);
                updated = jdbc.update("UPDATE products SET tax_rate = ? WHERE user_id = ? AND id IN (" + placeholders + ")", params.toArray());
            }
        } else if ("ORDER".equals(entity) && "SET_STATUS".equals(op)) {
            String status = String.valueOf(body.getOrDefault("status", "confirmed")).toLowerCase();
            params.add(status);
            params.add(userId);
            params.addAll(ids);
            updated = jdbc.update("UPDATE orders SET status = ? WHERE user_id = ? AND id IN (" + placeholders + ")", params.toArray());
        }

        jdbc.update(
                "INSERT INTO activity_logs (id, user_id, actor_email, module_name, action, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                UUID.randomUUID().toString(), userId, actor, entity, "BULK_" + op,
                "Bulk " + op + " applied to " + updated + " " + entity.toLowerCase() + "(s)", Instant.now().toString()
        );
        return ResponseEntity.ok(Map.of("updated_count", updated, "entity", entity, "operation", op));
    }

    @PostMapping("/validate-import")
    public Map<String, Object> validateCsvImport(@RequestBody Map<String, String> body) {
        String target = body.getOrDefault("target", "PRODUCT").toUpperCase();
        String csv = body.getOrDefault("csv", "");
        String[] lines = csv.split("\\r?\\n");
        List<Map<String, Object>> validRows = new ArrayList<>();
        List<Map<String, Object>> errorRows = new ArrayList<>();

        for (int i = 0; i < lines.length; i++) {
            String line = lines[i].trim();
            if (line.isBlank()) continue;
            if (i == 0 && (line.toLowerCase().startsWith("name,") || line.toLowerCase().startsWith("customer"))) continue;
            String[] cols = line.split(",");
            List<String> errs = new ArrayList<>();

            if ("CUSTOMER".equals(target)) {
                String name = cols.length > 0 ? cols[0].trim() : "";
                String email = cols.length > 1 ? cols[1].trim() : "";
                String phone = cols.length > 2 ? cols[2].trim() : "";
                if (name.isBlank()) errs.add("Missing customer name");
                if (!email.isBlank() && !email.contains("@")) errs.add("Invalid email format");
                if (!phone.isBlank() && phone.length() < 8) errs.add("Phone shorter than 8 digits");
                if (errs.isEmpty()) validRows.add(Map.of("row", i + 1, "name", name, "email", email, "phone", phone));
                else errorRows.add(Map.of("row", i + 1, "raw", line, "errors", errs));
            } else {
                String name = cols.length > 0 ? cols[0].trim() : "";
                String sku = cols.length > 1 ? cols[1].trim() : "";
                double price = 0.0;
                try { price = cols.length > 2 ? Double.parseDouble(cols[2].trim()) : -1; } catch (Exception ex) { price = -1; }
                if (name.isBlank()) errs.add("Missing product name");
                if (sku.isBlank()) errs.add("Missing SKU");
                if (price < 0) errs.add("Invalid numeric selling price");
                if (errs.isEmpty()) validRows.add(Map.of("row", i + 1, "name", name, "sku", sku, "selling_price", price));
                else errorRows.add(Map.of("row", i + 1, "raw", line, "errors", errs));
            }
        }
        return Map.of("target", target, "valid_count", validRows.size(), "error_count", errorRows.size(), "valid_rows", validRows, "error_rows", errorRows);
    }

    @GetMapping("/doc-sequences")
    public List<Map<String, Object>> listDocSequences(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList("SELECT * FROM custom_doc_sequences WHERE user_id = ? ORDER BY doc_type ASC", userId);
    }

    @PutMapping("/doc-sequences")
    public ResponseEntity<?> upsertDocSequence(@RequestHeader("X-User-Id") String userId, @RequestBody Map<String, Object> body) {
        String docType = String.valueOf(body.getOrDefault("doc_type", "INVOICE")).trim().toUpperCase();
        String prefix = String.valueOf(body.getOrDefault("prefix", "FK")).trim().toUpperCase();
        String sep = String.valueOf(body.getOrDefault("separator_char", "-"));
        int nextNo = body.get("next_number") != null ? ((Number) body.get("next_number")).intValue() : 1001;
        int pad = body.get("pad_digits") != null ? ((Number) body.get("pad_digits")).intValue() : 4;
        String now = Instant.now().toString();
        jdbc.update(
                """
                INSERT INTO custom_doc_sequences (id, user_id, doc_type, prefix, separator_char, next_number, pad_digits, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE prefix = VALUES(prefix), separator_char = VALUES(separator_char),
                    next_number = VALUES(next_number), pad_digits = VALUES(pad_digits), updated_at = VALUES(updated_at)
                """,
                UUID.randomUUID().toString(), userId, docType, prefix, sep, nextNo, pad, now
        );
        return ResponseEntity.ok(jdbc.queryForMap("SELECT * FROM custom_doc_sequences WHERE user_id = ? AND doc_type = ?", userId, docType));
    }
}
