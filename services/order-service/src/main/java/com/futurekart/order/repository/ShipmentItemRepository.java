package com.futurekart.order.repository;

import com.futurekart.order.entity.ShipmentItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ShipmentItemRepository extends JpaRepository<ShipmentItem, String> {
    List<ShipmentItem> findByShipmentIdIn(List<String> shipmentIds);
    List<ShipmentItem> findByShipmentId(String shipmentId);
}
