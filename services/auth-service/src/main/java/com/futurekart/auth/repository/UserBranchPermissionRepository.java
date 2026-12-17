package com.futurekart.auth.repository;

import com.futurekart.auth.entity.UserBranchPermission;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserBranchPermissionRepository extends JpaRepository<UserBranchPermission, String> {
    List<UserBranchPermission> findByTenantId(String tenantId);
    List<UserBranchPermission> findByUserId(String userId);
    Optional<UserBranchPermission> findByUserIdAndBranchId(String userId, String branchId);
    void deleteByUserId(String userId);
}
