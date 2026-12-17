package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.WarehouseStock;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface WarehouseStockRepository extends JpaRepository<WarehouseStock, String> {
    List<WarehouseStock> findByWarehouseIdAndUserId(String warehouseId, String userId);
    List<WarehouseStock> findByProductIdAndUserId(String productId, String userId);
    Optional<WarehouseStock> findByWarehouseIdAndProductId(String warehouseId, String productId);
}
