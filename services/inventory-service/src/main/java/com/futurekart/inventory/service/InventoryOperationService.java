package com.futurekart.inventory.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.futurekart.inventory.controller.InventoryController.DeductItemRequest;
import com.futurekart.inventory.entity.Product;
import com.futurekart.inventory.repository.ProductRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;

/**
 * Applies order stock operations and their replay record in one inventory database transaction.
 * Product locks are always acquired in product-id order to avoid cross-cart deadlocks.
 */
@Service
public class InventoryOperationService {
    public static class IdempotencyKeyConflictException extends IllegalArgumentException {
        public IdempotencyKeyConflictException(String message) { super(message); }
    }
    private final JdbcTemplate jdbc;
    private final ProductRepository products;
    private final StockLedgerService ledger;
    private final ObjectMapper mapper;

    public InventoryOperationService(JdbcTemplate jdbc, ProductRepository products,
                                     StockLedgerService ledger, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.products = products;
        this.ledger = ledger;
        this.mapper = mapper;
    }

    @Transactional
    public List<Map<String, Object>> deduct(String userId, String key, List<DeductItemRequest> items) {
        List<DeductItemRequest> clean = normalize(items);
        String hash = hash("DEDUCT", clean);
        Operation op = begin(userId, key, "DEDUCT", hash);
        if (op.completed()) return decodeList(op.response());

        Map<String, Product> locked = lockProducts(userId, clean);
        List<Map<String, Object>> verified = new ArrayList<>();
        for (DeductItemRequest item : clean) {
            Product p = locked.get(item.product_id());
            if (p == null) throw new IllegalArgumentException("Product not found: " + item.product_id());
            if (!"service".equalsIgnoreCase(p.getItemType())) {
                int current = Objects.requireNonNullElse(p.getStockQuantity(), 0);
                int reserved = Objects.requireNonNullElse(p.getReservedQuantity(), 0);
                int available = current - reserved;
                if (available < item.quantity()) {
                    throw new IllegalArgumentException("Insufficient available stock for " + p.getName()
                            + ". Available: " + Math.max(0, available));
                }
                if (ledger != null) {
                    ledger.applyMovement(userId, p, null, null, "SALE", -item.quantity(), p.getCostPrice(),
                            "ORDER", key, "Order inventory deduction " + key);
                } else {
                    p.setStockQuantity(current - item.quantity());
                    products.save(p);
                }
            }
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("product_id", p.getId());
            row.put("product_name", p.getName());
            row.put("item_type", p.getItemType() != null ? p.getItemType() : "product");
            row.put("quantity", item.quantity());
            row.put("unit_price", p.getSellingPrice());
            row.put("hsn_sac_code", p.getHsnSacCode() != null ? p.getHsnSacCode() : "");
            row.put("tax_exempt", p.isTaxExempt());
            row.put("tax_rate", p.isTaxExempt() ? 0.0 : Objects.requireNonNullElse(p.getTaxRate(), 5.0));
            verified.add(row);
        }
        complete(userId, key, verified);
        return verified;
    }

    @Transactional
    public Map<String, Object> restore(String userId, String key, List<DeductItemRequest> items) {
        List<DeductItemRequest> clean = normalize(items);
        String hash = hash("RESTORE", clean);
        Operation op = begin(userId, key, "RESTORE", hash);
        if (op.completed()) return decodeMap(op.response());

        Map<String, Product> locked = lockProducts(userId, clean);
        for (DeductItemRequest item : clean) {
            Product p = locked.get(item.product_id());
            if (p == null) throw new IllegalArgumentException("Product not found: " + item.product_id());
            if (!"service".equalsIgnoreCase(p.getItemType())) {
                if (ledger != null) {
                    ledger.applyMovement(userId, p, null, null, "STOCK_IN", item.quantity(), p.getCostPrice(),
                            "ORDER_CANCEL", key, "Restored stock from order operation " + key);
                } else {
                    p.setStockQuantity(Objects.requireNonNullElse(p.getStockQuantity(), 0) + item.quantity());
                    products.save(p);
                }
            }
        }
        Map<String, Object> response = Map.of("restored", true);
        complete(userId, key, response);
        return response;
    }

    private List<DeductItemRequest> normalize(List<DeductItemRequest> items) {
        if (items == null || items.isEmpty()) throw new IllegalArgumentException("Items cannot be empty");
        if (items.size() > 100) throw new IllegalArgumentException("A stock operation cannot exceed 100 lines");
        List<DeductItemRequest> clean = items.stream()
                .map(i -> new DeductItemRequest(i.product_id().trim(), i.quantity()))
                .toList();
        if (clean.stream().anyMatch(i -> i.product_id().isBlank() || i.quantity() == null || i.quantity() < 1))
            throw new IllegalArgumentException("Product and positive quantity are required");
        return clean;
    }

    private Map<String, Product> lockProducts(String userId, List<DeductItemRequest> items) {
        Map<String, Product> locked = new HashMap<>();
        items.stream().map(DeductItemRequest::product_id).distinct().sorted().forEach(id ->
                products.lockByIdAndUserId(id, userId).ifPresent(p -> locked.put(id, p)));
        return locked;
    }

    private Operation begin(String userId, String key, String type, String hash) {
        if (key == null || key.isBlank() || key.length() > 64)
            throw new IllegalArgumentException("Idempotency-Key is required and must be at most 64 characters");
        String id = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO inventory_operations (id,user_id,idempotency_key,operation_type,request_hash,status,created_at) "
                        + "VALUES (?,?,?,?,?,'PENDING',?) ON DUPLICATE KEY UPDATE id=id",
                id, userId, key, type, hash, java.sql.Timestamp.from(Instant.now()));
        Map<String, Object> row = jdbc.queryForMap("SELECT operation_type,request_hash,status,response_json "
                + "FROM inventory_operations WHERE user_id=? AND idempotency_key=? FOR UPDATE", userId, key);
        if (!type.equals(row.get("operation_type")) || !hash.equals(row.get("request_hash")))
            throw new IdempotencyKeyConflictException("Idempotency-Key was already used with different operation details");
        return new Operation("COMPLETED".equals(row.get("status")), (String) row.get("response_json"));
    }

    private void complete(String userId, String key, Object response) {
        try {
            jdbc.update("UPDATE inventory_operations SET status='COMPLETED',response_json=?,completed_at=? "
                            + "WHERE user_id=? AND idempotency_key=? AND status='PENDING'",
                    mapper.writeValueAsString(response), java.sql.Timestamp.from(Instant.now()), userId, key);
        } catch (Exception e) {
            throw new IllegalStateException("Could not persist inventory operation result", e);
        }
    }

    private String hash(String type, List<DeductItemRequest> items) {
        try {
            List<DeductItemRequest> canonical = items.stream()
                    .sorted(Comparator.comparing(DeductItemRequest::product_id).thenComparing(DeductItemRequest::quantity))
                    .toList();
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(mapper.writeValueAsBytes(Map.of("type", type, "items", canonical)));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException("Could not fingerprint inventory operation", e);
        }
    }

    private List<Map<String, Object>> decodeList(String json) {
        try { return mapper.readValue(json, new TypeReference<>() {}); }
        catch (Exception e) { throw new IllegalStateException("Stored inventory result is unreadable", e); }
    }

    private Map<String, Object> decodeMap(String json) {
        try { return mapper.readValue(json, new TypeReference<>() {}); }
        catch (Exception e) { throw new IllegalStateException("Stored inventory result is unreadable", e); }
    }

    private record Operation(boolean completed, String response) {}
}
