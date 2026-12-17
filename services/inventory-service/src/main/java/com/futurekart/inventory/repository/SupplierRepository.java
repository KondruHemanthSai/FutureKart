package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.Supplier;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SupplierRepository extends JpaRepository<Supplier, String> {
    List<Supplier> findByUserIdOrderByNameAsc(String userId);
    Optional<Supplier> findByIdAndUserId(String id, String userId);
}
