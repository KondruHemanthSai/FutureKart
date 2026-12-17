package com.futurekart.order.service;

import com.futurekart.order.entity.InvoiceSequence;
import com.futurekart.order.repository.InvoiceSequenceRepository;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Generates FY-scoped sequential document numbers, BigDecimal GST rounding helpers,
 * and bridges customer ledger sync across order-service -> inventory-service.
 */
@Service
public class BillingSupportService {

    private final InvoiceSequenceRepository seqRepo;
    private final JdbcTemplate jdbc;
    private final RestClient authClient;
    private final RestClient inventoryClient;

    public BillingSupportService(InvoiceSequenceRepository seqRepo, JdbcTemplate jdbc, RestClient.Builder restClientBuilder) {
        this.seqRepo = seqRepo;
        this.jdbc = jdbc;
        this.authClient = restClientBuilder.baseUrl("http://auth-service").build();
        this.inventoryClient = restClientBuilder.baseUrl("http://inventory-service").build();
    }

    public Map<String, Object> fetchBusinessConfig(String userId) {
        try {
            Map<String, Object> biz = authClient.get()
                    .uri("/api/business")
                    .header("X-User-Id", userId)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            return biz != null ? biz : Map.of();
        } catch (Exception ex) {
            return Map.of();
        }
    }

    public void requireOwnedCustomer(String tenantId, String customerId) {
        if (customerId == null || customerId.isBlank()) return;
        if (!Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM customers WHERE user_id = ? AND id = ?)",
                Boolean.class, tenantId, customerId.trim()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select a customer from your organization");
        }
    }

    @Transactional
    public String nextDocumentNumber(String userId, String docType, String financialYearOverride) {
        Map<String, Object> biz = fetchBusinessConfig(userId);
        String fy = (financialYearOverride != null && !financialYearOverride.isBlank())
                ? financialYearOverride
                : String.valueOf(biz.getOrDefault("financial_year", "2026-27"));
        String basePrefix = String.valueOf(biz.getOrDefault("invoice_prefix", "FK"));

        String typeTag = switch (docType) {
            case "PROFORMA" -> "PRO";
            case "CREDIT_NOTE" -> "CN";
            case "DEBIT_NOTE" -> "DN";
            case "QUOTATION" -> "QT";
            case "RECEIPT" -> "RCPT";
            default -> "INV";
        };

        InvoiceSequence seq = seqRepo.findByUserIdAndFinancialYearAndDocType(userId, fy, docType)
                .orElseGet(() -> {
                    InvoiceSequence fresh = new InvoiceSequence();
                    fresh.setId(UUID.randomUUID().toString());
                    fresh.setUserId(userId);
                    fresh.setFinancialYear(fy);
                    fresh.setDocType(docType);
                    fresh.setNextNumber(1);
                    return fresh;
                });

        int current = seq.getNextNumber();
        seq.setNextNumber(current + 1);
        seqRepo.save(seq);

        try {
            var custom = jdbc.queryForList("SELECT * FROM custom_doc_sequences WHERE user_id = ? AND doc_type = ? LIMIT 1", userId, docType);
            if (!custom.isEmpty()) {
                var row = custom.get(0);
                int customNum = ((Number) row.get("next_number")).intValue();
                int pad = ((Number) row.get("pad_digits")).intValue();
                String sep = String.valueOf(row.getOrDefault("separator_char", "-"));
                String pfx = String.valueOf(row.getOrDefault("prefix", "FK"));
                jdbc.update("UPDATE custom_doc_sequences SET next_number = ? WHERE id = ?", customNum + 1, row.get("id"));
                return pfx + sep + String.format("%0" + Math.max(2, pad) + "d", customNum);
            }
        } catch (Exception ignored) {
        }

        return String.format("%s-%s/%s/%04d", basePrefix, typeTag, fy, current);
    }

    public void emitNotification(
            String userId,
            String eventType,
            String channel,
            String recipient,
            String title,
            String message,
            String entityType,
            String entityId
    ) {
        try {
            String now = java.time.Instant.now().toString();
            jdbc.update(
                    """
                    INSERT INTO notifications (id, user_id, channel, event_type, recipient, title, message, status,
                        retry_count, max_retries, entity_type, entity_id, is_read, created_at, sent_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'SENT', 0, 3, ?, ?, FALSE, ?, ?)
                    """,
                    UUID.randomUUID().toString(), userId, channel, eventType,
                    recipient != null && !recipient.isBlank() ? recipient : "Team",
                    title, message, entityType, entityId, now, now
            );
        } catch (Exception ignored) {
        }
    }

    public void postCustomerTransaction(
            String userId,
            String customerId,
            String txType,
            double amount,
            String referenceNo,
            String paymentMode,
            String notes
    ) {
        if (customerId == null || customerId.isBlank() || amount <= 0.0) return;
        try {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("tx_type", txType);
            payload.put("amount", round2(amount));
            if (referenceNo != null) payload.put("reference_no", referenceNo);
            if (paymentMode != null) payload.put("payment_mode", paymentMode);
            if (notes != null) payload.put("notes", notes);

            inventoryClient.post()
                    .uri("/api/customers/{id}/transactions", customerId)
                    .header("X-User-Id", userId)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception ignored) {
            // Keep billing resilient even if customer record was archived/external
        }
    }

    public static double round2(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }
}
