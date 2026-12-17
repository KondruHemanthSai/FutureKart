package com.futurekart.order.repository;

import com.futurekart.order.entity.Vehicle;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface VehicleRepository extends JpaRepository<Vehicle, String> {
    List<Vehicle> findByUserIdOrderByRegistrationNumberAsc(String userId);
    Optional<Vehicle> findByIdAndUserId(String id, String userId);
}
