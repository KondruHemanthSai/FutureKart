package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.PurchaseOrder;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, String> {
    List<PurchaseOrder> findByUserIdOrderByCreatedAtDesc(String userId);
    Optional<PurchaseOrder> findByIdAndUserId(String id, String userId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM PurchaseOrder p WHERE p.id = :id AND p.userId = :userId")
    Optional<PurchaseOrder> lockByIdAndUserId(String id, String userId);
}
