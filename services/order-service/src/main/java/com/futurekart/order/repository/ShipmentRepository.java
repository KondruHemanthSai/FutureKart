package com.futurekart.order.repository;

import com.futurekart.order.entity.Shipment;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface ShipmentRepository extends JpaRepository<Shipment, String> {
    List<Shipment> findByUserIdOrderByCreatedAtDesc(String userId);
    Optional<Shipment> findByIdAndUserId(String id, String userId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM Shipment s WHERE s.id = :id AND s.userId = :userId")
    Optional<Shipment> lockByIdAndUserId(String id, String userId);
    Optional<Shipment> findByTrackingNumber(String trackingNumber);
    List<Shipment> findByDriverIdAndUserIdOrderByCreatedAtDesc(String driverId, String userId);
    List<Shipment> findByVehicleIdAndUserIdOrderByCreatedAtDesc(String vehicleId, String userId);
}
