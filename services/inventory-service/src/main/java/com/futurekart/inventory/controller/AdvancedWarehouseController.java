package com.futurekart.inventory.controller;

import com.futurekart.inventory.entity.Product;
import com.futurekart.inventory.entity.StockReservation;
import com.futurekart.inventory.repository.ProductRepository;
import com.futurekart.inventory.repository.StockReservationRepository;
import com.futurekart.inventory.repository.WarehouseRepository;
import com.futurekart.inventory.security.RbacGuard;
import com.futurekart.inventory.service.StockLedgerService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

@RestController
@RequestMapping("/api/inventory")
public class AdvancedWarehouseController {

    public record BinRequest(
            @NotBlank String warehouse_id,
            @NotBlank String bin_code,
            String aisle,
            String rack,
            String product_id,
            @Min(1) Integer capacity_units
    ) {}

    public record TransferRequest(
            @NotBlank String from_warehouse_id,
            @NotBlank String to_warehouse_id,
            @NotBlank String product_id,
            @NotNull @Min(1) Integer quantity,
            String notes
    ) {}

    public record AdjustmentRequestInput(
            @NotBlank String product_id,
            String warehouse_id,
            @NotBlank String adjustment_type,
            @NotNull Integer quantity_delta,
            @NotBlank String reason
    ) {}

    private final JdbcTemplate jdbc;
    private final ProductRepository productRepo;
    private final WarehouseRepository warehouseRepo;
    private final StockReservationRepository reservationRepo;
    private final StockLedgerService ledgerService;

    public AdvancedWarehouseController(
            JdbcTemplate jdbc,
            ProductRepository productRepo,
            WarehouseRepository warehouseRepo,
            StockReservationRepository reservationRepo,
            StockLedgerService ledgerService
    ) {
        this.jdbc = jdbc;
        this.productRepo = productRepo;
        this.warehouseRepo = warehouseRepo;
        this.reservationRepo = reservationRepo;
        this.ledgerService = ledgerService;
    }

    // ----------------------------------------------------------
    // WAREHOUSE BINS & LOCATIONS
    // ----------------------------------------------------------
    @GetMapping("/bins")
    public List<Map<String, Object>> listBins(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList(
                """
                SELECT b.*, w.name AS warehouse_name, p.name AS product_name, p.sku
                FROM warehouse_bins b
                JOIN warehouses w ON b.warehouse_id = w.id
                LEFT JOIN products p ON b.product_id = p.id
                WHERE b.user_id = ?
                ORDER BY w.name ASC, b.bin_code ASC
                """,
                userId
        );
    }

    @PostMapping("/bins")
    public ResponseEntity<?> createBin(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody BinRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing inventory:edit permission"));
        }
        if (warehouseRepo.findByIdAndUserId(body.warehouse_id(), userId).isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Warehouse not found"));
        }
        String id = UUID.randomUUID().toString();
        jdbc.update(
                """
                INSERT INTO warehouse_bins (id, user_id, warehouse_id, bin_code, aisle, rack, product_id, capacity_units, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                id, userId, body.warehouse_id(), body.bin_code().trim().toUpperCase(),
                body.aisle(), body.rack(), body.product_id() != null && !body.product_id().isBlank() ? body.product_id() : null,
                body.capacity_units() != null ? body.capacity_units() : 100, Instant.now().toString()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM warehouse_bins WHERE id = ?", id));
    }

    // ----------------------------------------------------------
    // WAREHOUSE STOCK TRANSFERS
    // ----------------------------------------------------------
    @GetMapping("/transfers")
    public List<Map<String, Object>> listTransfers(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList(
                """
                SELECT t.*, fw.name AS from_warehouse_name, tw.name AS to_warehouse_name
                FROM stock_transfers t
                LEFT JOIN warehouses fw ON t.from_warehouse_id = fw.id
                LEFT JOIN warehouses tw ON t.to_warehouse_id = tw.id
                WHERE t.user_id = ?
                ORDER BY t.created_at DESC
                """,
                userId
        );
    }

    @PostMapping("/transfers")
    @Transactional
    public ResponseEntity<?> transferStock(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody TransferRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing inventory:edit permission"));
        }
        if (body.from_warehouse_id().equals(body.to_warehouse_id())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Source and destination warehouses must differ"));
        }
        Product p = productRepo.findByIdAndUserId(body.product_id(), userId)
                .orElseThrow(() -> new IllegalArgumentException("Product not found"));
        if (warehouseRepo.findByIdAndUserId(body.from_warehouse_id(), userId).isEmpty()
                || warehouseRepo.findByIdAndUserId(body.to_warehouse_id(), userId).isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid source or destination warehouse"));
        }

        String trfNo = "TRF-" + (1000 + listTransfers(userId).size() + 1);
        ledgerService.applyMovement(userId, p, body.from_warehouse_id(), null, "TRANSFER_OUT",
                -body.quantity(), p.getCostPrice(), "TRANSFER", trfNo, "Transferred out to warehouse " + body.to_warehouse_id());
        ledgerService.applyMovement(userId, p, body.to_warehouse_id(), null, "TRANSFER_IN",
                body.quantity(), p.getCostPrice(), "TRANSFER", trfNo, "Transferred in from warehouse " + body.from_warehouse_id());

        String id = UUID.randomUUID().toString();
        jdbc.update(
                """
                INSERT INTO stock_transfers (id, user_id, transfer_number, from_warehouse_id, to_warehouse_id,
                    product_id, product_name, quantity, status, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?, ?)
                """,
                id, userId, trfNo, body.from_warehouse_id(), body.to_warehouse_id(),
                p.getId(), p.getName(), body.quantity(), body.notes(), Instant.now().toString()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM stock_transfers WHERE id = ?", id));
    }

    // ----------------------------------------------------------
    // BARCODE / QR SCANNER LOOKUP
    // ----------------------------------------------------------
    @GetMapping("/scan")
    public ResponseEntity<?> scanCode(@RequestHeader("X-User-Id") String userId, @RequestParam("code") String code) {
        String c = code.trim();
        Optional<Product> hit = productRepo.findByUserIdOrderByNameAsc(userId).stream()
                .filter(p -> !p.isArchived())
                .filter(p -> c.equalsIgnoreCase(p.getSku()) || c.equalsIgnoreCase(p.getBarcode()))
                .findFirst();
        if (hit.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "No product matches barcode/SKU: " + c));
        return ResponseEntity.ok(hit.get());
    }

    // ----------------------------------------------------------
    // RESERVATION EXPIRY SWEEP
    // ----------------------------------------------------------
    @PostMapping("/reservations/expire-overdue")
    @Transactional
    public Map<String, Object> expireReservations(@RequestHeader("X-User-Id") String userId) {
        return Map.of("expired_count", releaseOverdueReservationsForUser(userId));
    }

    @Scheduled(fixedDelay = 300000)
    public void scheduledReservationExpirySweep() {
        try {
            List<String> userIds = jdbc.queryForList(
                    "SELECT DISTINCT user_id FROM stock_reservations WHERE status = 'ACTIVE' AND expires_at < ?",
                    String.class, Instant.now().toString()
            );
            for (String uid : userIds) releaseOverdueReservationsForUser(uid);
        } catch (Exception ignored) {
        }
    }

    private int releaseOverdueReservationsForUser(String userId) {
        Instant now = Instant.now();
        int expired = 0;
        for (StockReservation res : reservationRepo.findByUserIdOrderByCreatedAtDesc(userId)) {
            if ("ACTIVE".equals(res.getStatus()) && Instant.parse(res.getExpiresAt()).isBefore(now)) {
                res.setStatus("EXPIRED");
                reservationRepo.save(res);
                productRepo.findByIdAndUserId(res.getProductId(), userId).ifPresent(p -> {
                    p.setReservedQuantity(Math.max(0, (p.getReservedQuantity() != null ? p.getReservedQuantity() : 0) - res.getQuantity()));
                    productRepo.save(p);
                });
                expired++;
            }
        }
        return expired;
    }

    // ----------------------------------------------------------
    // STOCK AGEING & FIFO / WEIGHTED-AVERAGE VALUATION
    // ----------------------------------------------------------
    @GetMapping("/ageing-report")
    public List<Map<String, Object>> stockAgeing(@RequestHeader("X-User-Id") String userId) {
        LocalDate today = LocalDate.now();
        List<Map<String, Object>> rows = jdbc.queryForList(
                """
                SELECT p.id, p.sku, p.name, p.stock_quantity, p.cost_price,
                       COALESCE(MAX(m.created_at), p.created_at) AS last_intake_at
                FROM products p
                LEFT JOIN stock_movements m ON p.id = m.product_id AND m.quantity_delta >= 0
                WHERE p.user_id = ? AND p.is_archived = FALSE AND p.item_type <> 'service'
                GROUP BY p.id, p.sku, p.name, p.stock_quantity, p.cost_price, p.created_at
                ORDER BY last_intake_at ASC
                """,
                userId
        );
        return rows.stream().map(r -> {
            String rawDate = String.valueOf(r.get("last_intake_at"));
            long ageDays = 0;
            try {
                ageDays = Math.max(0, ChronoUnit.DAYS.between(LocalDate.parse(rawDate.substring(0, 10)), today));
            } catch (Exception ignored) {}
            String bucket = ageDays <= 30 ? "0-30 Days" : ageDays <= 90 ? "31-90 Days" : "90+ Days";
            Map<String, Object> m = new LinkedHashMap<>(r);
            m.put("age_days", ageDays);
            m.put("ageing_bucket", bucket);
            return m;
        }).toList();
    }

    @GetMapping("/valuation-methods")
    public List<Map<String, Object>> valuationMethods(@RequestHeader("X-User-Id") String userId) {
        List<Product> products = productRepo.findByUserIdOrderByNameAsc(userId).stream()
                .filter(p -> !p.isArchived() && !"service".equalsIgnoreCase(p.getItemType()))
                .toList();
        return products.stream().map(p -> {
            int stock = p.getStockQuantity() != null ? p.getStockQuantity() : 0;
            double currentCost = p.getCostPrice() != null ? p.getCostPrice() : 0.0;

            Double weightedAvgCost = jdbc.queryForObject(
                    """
                    SELECT COALESCE(SUM(quantity_delta * unit_cost) / NULLIF(SUM(quantity_delta), 0), ?)
                    FROM stock_movements
                    WHERE product_id = ? AND quantity_delta > 0 AND unit_cost > 0
                    """,
                    Double.class, currentCost, p.getId()
            );
            double wac = weightedAvgCost != null ? Math.round(weightedAvgCost * 100.0) / 100.0 : currentCost;

            List<Map<String, Object>> batches = jdbc.queryForList(
                    "SELECT quantity, cost_price FROM product_batches WHERE product_id = ? AND quantity > 0 ORDER BY created_at ASC",
                    p.getId()
            );
            double fifoVal = 0.0;
            int remaining = stock;
            for (Map<String, Object> b : batches) {
                int take = Math.min(remaining, ((Number) b.get("quantity")).intValue());
                fifoVal += take * ((Number) b.get("cost_price")).doubleValue();
                remaining -= take;
                if (remaining <= 0) break;
            }
            if (remaining > 0) fifoVal += remaining * currentCost;

            return Map.<String, Object>of(
                    "product_id", p.getId(),
                    "sku", p.getSku(),
                    "name", p.getName(),
                    "stock_quantity", stock,
                    "standard_cost_valuation", Math.round(stock * currentCost * 100.0) / 100.0,
                    "weighted_avg_unit_cost", wac,
                    "weighted_avg_valuation", Math.round(stock * wac * 100.0) / 100.0,
                    "fifo_valuation", Math.round(fifoVal * 100.0) / 100.0
            );
        }).toList();
    }

    // ----------------------------------------------------------
    // INVENTORY ADJUSTMENT APPROVAL WORKFLOW
    // ----------------------------------------------------------
    @GetMapping("/adjustments/requests")
    public List<Map<String, Object>> listAdjustmentRequests(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList(
                "SELECT * FROM inventory_adjustment_requests WHERE user_id = ? ORDER BY created_at DESC",
                userId
        );
    }

    @PostMapping("/adjustments/requests")
    @Transactional
    public ResponseEntity<?> submitAdjustmentRequest(
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody AdjustmentRequestInput body
    ) {
        Product p = productRepo.findByIdAndUserId(body.product_id(), userId)
                .orElseThrow(() -> new IllegalArgumentException("Product not found"));
        String id = UUID.randomUUID().toString();
        jdbc.update(
                """
                INSERT INTO inventory_adjustment_requests (id, user_id, product_id, product_name, warehouse_id,
                    adjustment_type, quantity_delta, reason, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
                """,
                id, userId, p.getId(), p.getName(), body.warehouse_id(),
                body.adjustment_type().trim().toUpperCase(), body.quantity_delta(),
                body.reason().trim(), Instant.now().toString()
        );
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(jdbc.queryForMap("SELECT * FROM inventory_adjustment_requests WHERE id = ?", id));
    }

    @PostMapping("/adjustments/requests/{id}/decide")
    @Transactional
    public ResponseEntity<?> decideAdjustment(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @RequestHeader(value = "X-User-Email", defaultValue = "Admin") String reviewer,
            @RequestBody Map<String, String> body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Insufficient permission"));
        }
        Map<String, Object> req = jdbc.queryForMap(
                "SELECT * FROM inventory_adjustment_requests WHERE id = ? AND user_id = ?", id, userId);
        if (!"PENDING".equals(req.get("status"))) {
            return ResponseEntity.badRequest().body(Map.of("error", "Adjustment request is already " + req.get("status")));
        }

        String decision = String.valueOf(body.getOrDefault("decision", "APPROVE")).toUpperCase();
        String now = Instant.now().toString();
        if ("APPROVE".equals(decision)) {
            Product p = productRepo.findByIdAndUserId(String.valueOf(req.get("product_id")), userId)
                    .orElseThrow(() -> new IllegalArgumentException("Product not found"));
            int delta = ((Number) req.get("quantity_delta")).intValue();
            ledgerService.applyMovement(
                    userId, p, req.get("warehouse_id") != null ? String.valueOf(req.get("warehouse_id")) : null,
                    null, String.valueOf(req.get("adjustment_type")), delta, p.getCostPrice(),
                    "ADJUSTMENT_APPROVAL", id.substring(0, 8), String.valueOf(req.get("reason"))
            );
            jdbc.update("UPDATE inventory_adjustment_requests SET status = 'APPROVED', reviewed_by = ?, reviewed_at = ? WHERE id = ?",
                    reviewer, now, id);
        } else {
            jdbc.update("UPDATE inventory_adjustment_requests SET status = 'REJECTED', reviewed_by = ?, reviewed_at = ? WHERE id = ?",
                    reviewer, now, id);
        }
        return ResponseEntity.ok(jdbc.queryForMap("SELECT * FROM inventory_adjustment_requests WHERE id = ?", id));
    }
}
