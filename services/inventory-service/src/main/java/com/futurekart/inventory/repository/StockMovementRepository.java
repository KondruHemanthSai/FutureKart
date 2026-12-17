package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.StockMovement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface StockMovementRepository extends JpaRepository<StockMovement, String> {
    List<StockMovement> findByUserIdOrderByCreatedAtDesc(String userId);
    List<StockMovement> findByProductIdAndUserIdOrderByCreatedAtDesc(String productId, String userId);
}
