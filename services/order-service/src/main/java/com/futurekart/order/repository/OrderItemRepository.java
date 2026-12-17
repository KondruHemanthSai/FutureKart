package com.futurekart.order.repository;

import com.futurekart.order.entity.OrderItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OrderItemRepository extends JpaRepository<OrderItem, String> {
    List<OrderItem> findByOrderIdIn(List<String> orderIds);
    List<OrderItem> findByOrderId(String orderId);
    void deleteByOrderId(String orderId);
}
