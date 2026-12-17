package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.PurchaseReturn;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PurchaseReturnRepository extends JpaRepository<PurchaseReturn, String> {
    List<PurchaseReturn> findByUserIdOrderByCreatedAtDesc(String userId);
}
