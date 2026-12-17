package com.futurekart.order.repository;

import com.futurekart.order.entity.Order;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface OrderRepository extends JpaRepository<Order, String> {
    List<Order> findByUserIdAndStatusOrderByCreatedAtDesc(String userId, String status);
    List<Order> findByUserIdOrderByCreatedAtDesc(String userId);
    Optional<Order> findByIdAndUserId(String id, String userId);

    @Query("SELECT COALESCE(MAX(o.orderNumber), 1000) FROM Order o")
    Integer findMaxOrderNumber();
}
