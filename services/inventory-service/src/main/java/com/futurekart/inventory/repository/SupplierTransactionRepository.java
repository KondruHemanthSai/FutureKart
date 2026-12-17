package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.SupplierTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SupplierTransactionRepository extends JpaRepository<SupplierTransaction, String> {
    List<SupplierTransaction> findBySupplierIdAndUserIdOrderByTxDateAscCreatedAtAsc(String supplierId, String userId);
}
