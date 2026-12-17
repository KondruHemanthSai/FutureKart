package com.futurekart.inventory.service;

import com.futurekart.inventory.entity.*;
import com.futurekart.inventory.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Shared atomic stock ledger ensuring all stock mutations update product balances,
 * warehouse-level stock, optional batch records, availability status, and stock_movements consistently.
 */
@Service
public class StockLedgerService {

    private final ProductRepository productRepo;
    private final WarehouseRepository warehouseRepo;
    private final WarehouseStockRepository warehouseStockRepo;
    private final ProductBatchRepository batchRepo;
    private final StockMovementRepository movementRepo;

    public StockLedgerService(
            ProductRepository productRepo,
            WarehouseRepository warehouseRepo,
            WarehouseStockRepository warehouseStockRepo,
            ProductBatchRepository batchRepo,
            StockMovementRepository movementRepo
    ) {
        this.productRepo = productRepo;
        this.warehouseRepo = warehouseRepo;
        this.warehouseStockRepo = warehouseStockRepo;
        this.batchRepo = batchRepo;
        this.movementRepo = movementRepo;
    }

    @Transactional
    public Warehouse ensureDefaultWarehouse(String userId) {
        return warehouseRepo.findFirstByUserIdAndIsDefaultTrue(userId).orElseGet(() -> {
            List<Warehouse> existing = warehouseRepo.findByUserIdOrderByIsDefaultDescNameAsc(userId);
            if (!existing.isEmpty()) {
                Warehouse first = existing.get(0);
                first.setDefault(true);
                return warehouseRepo.save(first);
            }
            Warehouse wh = new Warehouse();
            wh.setId(UUID.randomUUID().toString());
            wh.setUserId(userId);
            wh.setCode("WH-MAIN");
            wh.setName("Main Warehouse");
            wh.setDefault(true);
            wh.setActive(true);
            wh.setCreatedAt(Instant.now().toString());
            return warehouseRepo.save(wh);
        });
    }

    @Transactional
    public StockMovement applyMovement(
            String userId,
            Product product,
            String warehouseId,
            String batchId,
            String movementType,
            int delta,
            Double unitCost,
            String referenceType,
            String referenceNo,
            String notes
    ) {
        String now = Instant.now().toString();
        String targetWhId = (warehouseId != null && !warehouseId.isBlank())
                ? warehouseId
                : ensureDefaultWarehouse(userId).getId();
        if (warehouseRepo.findByIdAndUserId(targetWhId, userId).isEmpty()) {
            throw new IllegalArgumentException("Select a warehouse from your organization");
        }

        int current = product.getStockQuantity() != null ? product.getStockQuantity() : 0;
        int reserved = product.getReservedQuantity() != null ? product.getReservedQuantity() : 0;
        int nextBalance = current + delta;

        if (!"service".equalsIgnoreCase(product.getItemType())) {
            if (nextBalance < 0) {
                throw new IllegalArgumentException(
                        "Insufficient stock for " + product.getName() + ". Available: " + current);
            }
            if (delta < 0 && nextBalance < reserved && !"RECONCILIATION".equals(movementType)) {
                throw new IllegalArgumentException(
                        "Stock is reserved for open orders (" + reserved + " reserved) for " + product.getName());
            }
        }

        product.setStockQuantity(Math.max(0, nextBalance));
        if (!"discontinued".equalsIgnoreCase(product.getAvailabilityStatus())
                && !"service".equalsIgnoreCase(product.getItemType())) {
            product.setAvailabilityStatus(product.getStockQuantity() <= 0 ? "out_of_stock" : "available");
        }
        product.setUpdatedAt(now);
        productRepo.save(product);

        if (!"OPENING".equals(movementType)) {
            WarehouseStock ws = warehouseStockRepo.findByWarehouseIdAndProductId(targetWhId, product.getId())
                    .orElseGet(() -> {
                        WarehouseStock fresh = new WarehouseStock();
                        fresh.setId(UUID.randomUUID().toString());
                        fresh.setUserId(userId);
                        fresh.setWarehouseId(targetWhId);
                        fresh.setProductId(product.getId());
                        fresh.setQuantity(0);
                        fresh.setReservedQuantity(0);
                        fresh.setUpdatedAt(now);
                        return fresh;
                    });
            ws.setQuantity(Math.max(0, (ws.getQuantity() != null ? ws.getQuantity() : 0) + delta));
            ws.setUpdatedAt(now);
            warehouseStockRepo.save(ws);
        }

        if (batchId != null && !batchId.isBlank()) {
            batchRepo.findByIdAndUserId(batchId, userId).ifPresent(batch -> {
                int bQty = batch.getQuantity() != null ? batch.getQuantity() : 0;
                batch.setQuantity(Math.max(0, bQty + delta));
                if ("DAMAGED".equals(movementType) && delta < 0) {
                    batch.setDamagedQuantity((batch.getDamagedQuantity() != null ? batch.getDamagedQuantity() : 0) + Math.abs(delta));
                } else if ("EXPIRED".equals(movementType) && delta < 0) {
                    batch.setExpiredQuantity((batch.getExpiredQuantity() != null ? batch.getExpiredQuantity() : 0) + Math.abs(delta));
                }
                batchRepo.save(batch);
            });
        }

        StockMovement mv = new StockMovement();
        mv.setId(UUID.randomUUID().toString());
        mv.setUserId(userId);
        mv.setProductId(product.getId());
        mv.setWarehouseId(targetWhId);
        mv.setBatchId(batchId);
        mv.setMovementType(movementType);
        mv.setQuantityDelta(delta);
        mv.setBalanceAfter(product.getStockQuantity());
        mv.setUnitCost(unitCost != null ? unitCost : (product.getCostPrice() != null ? product.getCostPrice() : 0.0));
        mv.setReferenceType(referenceType);
        mv.setReferenceNo(referenceNo);
        mv.setNotes(notes);
        mv.setCreatedAt(now);
        return movementRepo.save(mv);
    }
}
