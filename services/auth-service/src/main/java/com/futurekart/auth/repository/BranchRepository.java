package com.futurekart.auth.repository;

import com.futurekart.auth.entity.Branch;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BranchRepository extends JpaRepository<Branch, String> {
    List<Branch> findByTenantIdOrderByHeadquartersDescNameAsc(String tenantId);
    Optional<Branch> findByIdAndTenantId(String id, String tenantId);
    boolean existsByTenantIdAndCodeIgnoreCase(String tenantId, String code);
}
