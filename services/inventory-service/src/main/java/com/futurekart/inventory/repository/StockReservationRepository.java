package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.StockReservation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface StockReservationRepository extends JpaRepository<StockReservation, String> {
    List<StockReservation> findByUserIdOrderByCreatedAtDesc(String userId);
    Optional<StockReservation> findByIdAndUserId(String id, String userId);
}
