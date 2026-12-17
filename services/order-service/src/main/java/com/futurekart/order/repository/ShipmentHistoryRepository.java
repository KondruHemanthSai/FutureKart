package com.futurekart.order.repository;

import com.futurekart.order.entity.ShipmentHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ShipmentHistoryRepository extends JpaRepository<ShipmentHistory, String> {
    List<ShipmentHistory> findByShipmentIdOrderByCreatedAtDesc(String shipmentId);
}
