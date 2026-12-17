package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.PurchaseInvoice;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface PurchaseInvoiceRepository extends JpaRepository<PurchaseInvoice, String> {
    List<PurchaseInvoice> findByUserIdOrderByCreatedAtDesc(String userId);
    Optional<PurchaseInvoice> findByIdAndUserId(String id, String userId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM PurchaseInvoice i WHERE i.id = :id AND i.userId = :userId")
    Optional<PurchaseInvoice> lockByIdAndUserId(String id, String userId);
}
