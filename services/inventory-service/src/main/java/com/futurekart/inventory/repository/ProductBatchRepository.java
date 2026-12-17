package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.ProductBatch;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProductBatchRepository extends JpaRepository<ProductBatch, String> {
    List<ProductBatch> findByUserIdOrderByExpiryDateAscCreatedAtDesc(String userId);
    List<ProductBatch> findByProductIdAndUserIdOrderByExpiryDateAsc(String productId, String userId);
    Optional<ProductBatch> findByIdAndUserId(String id, String userId);
}
