package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.PurchaseOrderItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PurchaseOrderItemRepository extends JpaRepository<PurchaseOrderItem, String> {
    List<PurchaseOrderItem> findByPoIdIn(List<String> poIds);
    List<PurchaseOrderItem> findByPoId(String poId);
}
