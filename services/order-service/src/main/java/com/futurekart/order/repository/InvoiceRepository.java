package com.futurekart.order.repository;

import com.futurekart.order.entity.Invoice;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface InvoiceRepository extends JpaRepository<Invoice, String> {
    List<Invoice> findByUserIdOrderByCreatedAtDesc(String userId);
    Optional<Invoice> findByIdAndUserId(String id, String userId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Invoice i WHERE i.id = :id AND i.userId = :userId")
    Optional<Invoice> lockByIdAndUserId(String id, String userId);
    Optional<Invoice> findByShareToken(String shareToken);
    List<Invoice> findByCustomerIdAndUserIdOrderByIssueDateAsc(String customerId, String userId);
}
