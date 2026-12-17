package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.Warehouse;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface WarehouseRepository extends JpaRepository<Warehouse, String> {
    List<Warehouse> findByUserIdOrderByIsDefaultDescNameAsc(String userId);
    Optional<Warehouse> findByIdAndUserId(String id, String userId);
    Optional<Warehouse> findFirstByUserIdAndIsDefaultTrue(String userId);
}
