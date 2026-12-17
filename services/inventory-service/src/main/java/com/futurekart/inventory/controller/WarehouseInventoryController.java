package com.futurekart.inventory.controller;

import com.futurekart.inventory.entity.*;
import com.futurekart.inventory.repository.*;
import com.futurekart.inventory.security.RbacGuard;
import com.futurekart.inventory.service.StockLedgerService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
public class WarehouseInventoryController {

    public record WarehouseRequest(
            @NotBlank(message = "Warehouse code is required") @Size(max = 30) String code,
            @NotBlank(message = "Warehouse name is required") @Size(max = 150) String name,
            @Size(max = 255) String address,
            @Size(max = 100) String city,
            Boolean is_default
    ) {}

    public record StockMovementRequest(
            @NotBlank(message = "Product ID is required") String product_id,
            String warehouse_id,
            String batch_id,
            @NotBlank(message = "Movement type is required")
            @Pattern(regexp = "STOCK_IN|STOCK_OUT|DAMAGED|EXPIRED|ADJUSTMENT", message = "Invalid movement type") String movement_type,
            @NotNull(message = "Quantity is required") @Min(value = 1, message = "Quantity must be >= 1") Integer quantity,
            Boolean increase,
            Double unit_cost,
            String reference_no,
            String notes
    ) {}

    public record BatchRequest(
            @NotBlank(message = "Product ID is required") String product_id,
            String warehouse_id,
            @NotBlank(message = "Batch number is required") @Size(max = 60) String batch_number,
            String mfg_date,
            String expiry_date,
            @NotNull @Min(1) Integer quantity,
            Double cost_price
    ) {}

    public record ReservationRequest(
            @NotBlank(message = "Product ID is required") String product_id,
            String warehouse_id,
            @NotNull @Min(1) Integer quantity,
            @NotBlank(message = "Reference order/quote number is required") String reference_no,
            @Min(1) Integer ttl_hours
    ) {}

    public record ReconciliationItem(
            @NotBlank String product_id,
            @NotNull @Min(0) Integer counted_quantity,
            String warehouse_id,
            String notes
    ) {}

    private final WarehouseRepository warehouseRepo;
    private final WarehouseStockRepository warehouseStockRepo;
    private final ProductBatchRepository batchRepo;
    private final StockMovementRepository movementRepo;
    private final StockReservationRepository reservationRepo;
    private final ProductRepository productRepo;
    private final StockLedgerService ledgerService;

    public WarehouseInventoryController(
            WarehouseRepository warehouseRepo,
            WarehouseStockRepository warehouseStockRepo,
            ProductBatchRepository batchRepo,
            StockMovementRepository movementRepo,
            StockReservationRepository reservationRepo,
            ProductRepository productRepo,
            StockLedgerService ledgerService
    ) {
        this.warehouseRepo = warehouseRepo;
        this.warehouseStockRepo = warehouseStockRepo;
        this.batchRepo = batchRepo;
        this.movementRepo = movementRepo;
        this.reservationRepo = reservationRepo;
        this.productRepo = productRepo;
        this.ledgerService = ledgerService;
    }

    @GetMapping("/warehouses")
    public List<Warehouse> listWarehouses(@RequestHeader("X-User-Id") String userId) {
        ledgerService.ensureDefaultWarehouse(userId);
        return warehouseRepo.findByUserIdOrderByIsDefaultDescNameAsc(userId);
    }

    @PostMapping("/warehouses")
    @Transactional
    public ResponseEntity<?> createWarehouse(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody WarehouseRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing inventory:edit permission"));
        }
        Warehouse wh = new Warehouse();
        wh.setId(UUID.randomUUID().toString());
        wh.setUserId(userId);
        wh.setCode(body.code().trim().toUpperCase());
        wh.setName(body.name().trim());
        wh.setAddress(body.address());
        wh.setCity(body.city());
        wh.setDefault(Boolean.TRUE.equals(body.is_default()));
        wh.setActive(true);
        wh.setCreatedAt(Instant.now().toString());
        return ResponseEntity.status(HttpStatus.CREATED).body(warehouseRepo.save(wh));
    }

    @GetMapping("/inventory/warehouse-stock")
    public List<Map<String, Object>> getWarehouseStock(
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "warehouseId", required = false) String warehouseId
    ) {
        Map<String, String> whNames = warehouseRepo.findByUserIdOrderByIsDefaultDescNameAsc(userId).stream()
                .collect(Collectors.toMap(Warehouse::getId, Warehouse::getName, (a, b) -> a));
        Map<String, Product> prodMap = productRepo.findByUserIdOrderByNameAsc(userId).stream()
                .collect(Collectors.toMap(Product::getId, p -> p, (a, b) -> a));

        List<WarehouseStock> rows = (warehouseId != null && !warehouseId.isBlank())
                ? warehouseStockRepo.findByWarehouseIdAndUserId(warehouseId, userId)
                : warehouseRepo.findByUserIdOrderByIsDefaultDescNameAsc(userId).stream()
                        .flatMap(w -> warehouseStockRepo.findByWarehouseIdAndUserId(w.getId(), userId).stream())
                        .toList();

        return rows.stream().map(ws -> {
            Product p = prodMap.get(ws.getProductId());
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", ws.getId());
            m.put("warehouse_id", ws.getWarehouseId());
            m.put("warehouse_name", whNames.getOrDefault(ws.getWarehouseId(), "Warehouse"));
            m.put("product_id", ws.getProductId());
            m.put("product_name", p != null ? p.getName() : "Unknown");
            m.put("sku", p != null ? p.getSku() : "");
            m.put("quantity", ws.getQuantity());
            m.put("reserved_quantity", ws.getReservedQuantity());
            m.put("updated_at", ws.getUpdatedAt());
            return m;
        }).toList();
    }

    @GetMapping("/inventory/movements")
    public List<Map<String, Object>> listMovements(
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "productId", required = false) String productId,
            @RequestParam(value = "type", required = false) String type
    ) {
        Map<String, String> prodNames = productRepo.findByUserIdOrderByNameAsc(userId).stream()
                .collect(Collectors.toMap(Product::getId, Product::getName, (a, b) -> a));
        Map<String, String> whNames = warehouseRepo.findByUserIdOrderByIsDefaultDescNameAsc(userId).stream()
                .collect(Collectors.toMap(Warehouse::getId, Warehouse::getName, (a, b) -> a));

        List<StockMovement> list = (productId != null && !productId.isBlank())
                ? movementRepo.findByProductIdAndUserIdOrderByCreatedAtDesc(productId, userId)
                : movementRepo.findByUserIdOrderByCreatedAtDesc(userId);

        return list.stream()
                .filter(m -> type == null || type.isBlank() || "all".equalsIgnoreCase(type) || type.equalsIgnoreCase(m.getMovementType()))
                .limit(200)
                .map(m -> {
                    Map<String, Object> dto = new LinkedHashMap<>();
                    dto.put("id", m.getId());
                    dto.put("product_id", m.getProductId());
                    dto.put("product_name", prodNames.getOrDefault(m.getProductId(), "Product"));
                    dto.put("warehouse_id", m.getWarehouseId());
                    dto.put("warehouse_name", m.getWarehouseId() != null ? whNames.getOrDefault(m.getWarehouseId(), "Main") : "Main");
                    dto.put("movement_type", m.getMovementType());
                    dto.put("quantity_delta", m.getQuantityDelta());
                    dto.put("balance_after", m.getBalanceAfter());
                    dto.put("unit_cost", m.getUnitCost());
                    dto.put("reference_type", m.getReferenceType());
                    dto.put("reference_no", m.getReferenceNo());
                    dto.put("notes", m.getNotes());
                    dto.put("created_at", m.getCreatedAt());
                    return dto;
                }).toList();
    }

    @PostMapping("/inventory/movements")
    @Transactional
    public ResponseEntity<?> recordMovement(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody StockMovementRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing inventory:edit permission"));
        }

        Product p = productRepo.findByIdAndUserId(body.product_id(), userId)
                .orElseThrow(() -> new IllegalArgumentException("Product not found"));

        int delta;
        if ("STOCK_IN".equals(body.movement_type())) {
            delta = body.quantity();
        } else if ("ADJUSTMENT".equals(body.movement_type()) && Boolean.TRUE.equals(body.increase())) {
            delta = body.quantity();
        } else {
            delta = -body.quantity();
        }

        StockMovement mv = ledgerService.applyMovement(
                userId, p, body.warehouse_id(), body.batch_id(),
                body.movement_type(), delta, body.unit_cost(),
                "MANUAL", body.reference_no(), body.notes()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(mv);
    }

    @GetMapping("/inventory/batches")
    public List<Map<String, Object>> listBatches(@RequestHeader("X-User-Id") String userId) {
        Map<String, String> prodNames = productRepo.findByUserIdOrderByNameAsc(userId).stream()
                .collect(Collectors.toMap(Product::getId, Product::getName, (a, b) -> a));
        return batchRepo.findByUserIdOrderByExpiryDateAscCreatedAtDesc(userId).stream().map(b -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", b.getId());
            m.put("product_id", b.getProductId());
            m.put("product_name", prodNames.getOrDefault(b.getProductId(), "Product"));
            m.put("warehouse_id", b.getWarehouseId());
            m.put("batch_number", b.getBatchNumber());
            m.put("mfg_date", b.getMfgDate());
            m.put("expiry_date", b.getExpiryDate());
            m.put("quantity", b.getQuantity());
            m.put("damaged_quantity", b.getDamagedQuantity());
            m.put("expired_quantity", b.getExpiredQuantity());
            m.put("cost_price", b.getCostPrice());
            m.put("created_at", b.getCreatedAt());
            return m;
        }).toList();
    }

    @PostMapping("/inventory/batches")
    @Transactional
    public ResponseEntity<?> createBatch(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody BatchRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing inventory:edit permission"));
        }

        Product p = productRepo.findByIdAndUserId(body.product_id(), userId)
                .orElseThrow(() -> new IllegalArgumentException("Product not found"));
        String now = Instant.now().toString();
        String whId = (body.warehouse_id() != null && !body.warehouse_id().isBlank())
                ? body.warehouse_id()
                : ledgerService.ensureDefaultWarehouse(userId).getId();

        ProductBatch b = new ProductBatch();
        b.setId(UUID.randomUUID().toString());
        b.setUserId(userId);
        b.setProductId(p.getId());
        b.setWarehouseId(whId);
        b.setBatchNumber(body.batch_number().trim().toUpperCase());
        b.setMfgDate(body.mfg_date());
        b.setExpiryDate(body.expiry_date());
        b.setQuantity(0);
        b.setDamagedQuantity(0);
        b.setExpiredQuantity(0);
        b.setCostPrice(body.cost_price() != null ? body.cost_price() : p.getCostPrice());
        b.setCreatedAt(now);
        batchRepo.save(b);

        ledgerService.applyMovement(userId, p, whId, b.getId(), "STOCK_IN", body.quantity(),
                b.getCostPrice(), "BATCH", b.getBatchNumber(), "Batch intake (exp: " + body.expiry_date() + ")");
        return ResponseEntity.status(HttpStatus.CREATED).body(batchRepo.findById(b.getId()).orElse(b));
    }

    @GetMapping("/inventory/reservations")
    public List<Map<String, Object>> listReservations(@RequestHeader("X-User-Id") String userId) {
        Map<String, String> prodNames = productRepo.findByUserIdOrderByNameAsc(userId).stream()
                .collect(Collectors.toMap(Product::getId, Product::getName, (a, b) -> a));
        return reservationRepo.findByUserIdOrderByCreatedAtDesc(userId).stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r.getId());
            m.put("product_id", r.getProductId());
            m.put("product_name", prodNames.getOrDefault(r.getProductId(), "Product"));
            m.put("quantity", r.getQuantity());
            m.put("reference_no", r.getReferenceNo());
            m.put("status", r.getStatus());
            m.put("expires_at", r.getExpiresAt());
            m.put("created_at", r.getCreatedAt());
            return m;
        }).toList();
    }

    @PostMapping("/inventory/reservations")
    @Transactional
    public ResponseEntity<?> reserveStock(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody ReservationRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing inventory:edit permission"));
        }
        Product p = productRepo.findByIdAndUserId(body.product_id(), userId)
                .orElseThrow(() -> new IllegalArgumentException("Product not found"));
        int available = (p.getStockQuantity() != null ? p.getStockQuantity() : 0)
                - (p.getReservedQuantity() != null ? p.getReservedQuantity() : 0);
        if (available < body.quantity()) {
            throw new IllegalArgumentException("Only " + Math.max(0, available) + " units available to reserve");
        }

        p.setReservedQuantity((p.getReservedQuantity() != null ? p.getReservedQuantity() : 0) + body.quantity());
        productRepo.save(p);

        Instant now = Instant.now();
        int ttlHours = body.ttl_hours() != null ? body.ttl_hours() : 24;
        StockReservation res = new StockReservation();
        res.setId(UUID.randomUUID().toString());
        res.setUserId(userId);
        res.setProductId(p.getId());
        res.setWarehouseId(body.warehouse_id());
        res.setQuantity(body.quantity());
        res.setReferenceNo(body.reference_no().trim());
        res.setStatus("ACTIVE");
        res.setExpiresAt(now.plus(ttlHours, ChronoUnit.HOURS).toString());
        res.setCreatedAt(now.toString());
        return ResponseEntity.status(HttpStatus.CREATED).body(reservationRepo.save(res));
    }

    @PatchMapping("/inventory/reservations/{id}")
    @Transactional
    public ResponseEntity<?> updateReservation(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestBody Map<String, String> body
    ) {
        StockReservation res = reservationRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Reservation not found"));
        if (!"ACTIVE".equals(res.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Reservation is already " + res.getStatus()));
        }
        String action = String.valueOf(body.getOrDefault("action", "RELEASE")).toUpperCase();
        Product p = productRepo.findByIdAndUserId(res.getProductId(), userId)
                .orElseThrow(() -> new IllegalArgumentException("Product not found"));

        p.setReservedQuantity(Math.max(0, (p.getReservedQuantity() != null ? p.getReservedQuantity() : 0) - res.getQuantity()));
        if ("FULFILL".equals(action)) {
            res.setStatus("FULFILLED");
            ledgerService.applyMovement(userId, p, res.getWarehouseId(), null, "SALE", -res.getQuantity(),
                    p.getCostPrice(), "RESERVATION", res.getReferenceNo(), "Fulfilled reserved stock");
        } else {
            res.setStatus("RELEASED");
            productRepo.save(p);
        }
        return ResponseEntity.ok(reservationRepo.save(res));
    }

    @PostMapping("/inventory/reconcile")
    @Transactional
    public ResponseEntity<?> reconcileStock(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody @NotEmpty List<@Valid ReconciliationItem> items
    ) {
        if (!RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing inventory:edit permission"));
        }

        List<Map<String, Object>> results = new ArrayList<>();
        for (ReconciliationItem item : items) {
            Product p = productRepo.findByIdAndUserId(item.product_id(), userId)
                    .orElseThrow(() -> new IllegalArgumentException("Product not found: " + item.product_id()));
            int systemQty = p.getStockQuantity() != null ? p.getStockQuantity() : 0;
            int delta = item.counted_quantity() - systemQty;
            if (delta != 0) {
                ledgerService.applyMovement(userId, p, item.warehouse_id(), null, "RECONCILIATION", delta,
                        p.getCostPrice(), "AUDIT", "RECON-" + Instant.now().toString().substring(0, 10),
                        item.notes() != null ? item.notes() : ("Physical count variance: " + delta));
            }
            results.add(Map.of(
                    "product_id", p.getId(),
                    "product_name", p.getName(),
                    "system_before", systemQty,
                    "counted", item.counted_quantity(),
                    "variance", delta
            ));
        }
        return ResponseEntity.ok(Map.of("reconciled_count", results.size(), "items", results));
    }

    @GetMapping("/inventory/valuation")
    public Map<String, Object> getValuation(@RequestHeader("X-User-Id") String userId) {
        List<Product> products = productRepo.findByUserIdOrderByNameAsc(userId).stream()
                .filter(p -> !p.isArchived() && !"service".equalsIgnoreCase(p.getItemType()))
                .toList();

        double costValuation = 0.0;
        double retailValuation = 0.0;
        int totalUnits = 0;
        int reservedUnits = 0;
        for (Product p : products) {
            int qty = p.getStockQuantity() != null ? p.getStockQuantity() : 0;
            int res = p.getReservedQuantity() != null ? p.getReservedQuantity() : 0;
            totalUnits += qty;
            reservedUnits += res;
            costValuation += qty * (p.getCostPrice() != null ? p.getCostPrice() : 0.0);
            retailValuation += qty * (p.getSellingPrice() != null ? p.getSellingPrice() : 0.0);
        }

        String soonCutoff = Instant.now().plus(30, ChronoUnit.DAYS).toString().substring(0, 10);
        long expiringSoonBatches = batchRepo.findByUserIdOrderByExpiryDateAscCreatedAtDesc(userId).stream()
                .filter(b -> b.getQuantity() != null && b.getQuantity() > 0 && b.getExpiryDate() != null && !b.getExpiryDate().isBlank())
                .filter(b -> b.getExpiryDate().compareTo(soonCutoff) <= 0)
                .count();

        return Map.of(
                "total_skus", products.size(),
                "total_units", totalUnits,
                "reserved_units", reservedUnits,
                "cost_valuation", round2(costValuation),
                "retail_valuation", round2(retailValuation),
                "potential_margin", round2(retailValuation - costValuation),
                "expiring_soon_batches", expiringSoonBatches
        );
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
