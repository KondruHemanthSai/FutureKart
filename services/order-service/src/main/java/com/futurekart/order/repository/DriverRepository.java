package com.futurekart.order.repository;

import com.futurekart.order.entity.Driver;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DriverRepository extends JpaRepository<Driver, String> {
    @org.springframework.data.jpa.repository.Query(value = """
            SELECT d.* FROM drivers d
            JOIN demo_users u ON u.id = d.account_id AND u.tenant_id = d.user_id
            WHERE d.user_id = :tenantId AND u.id = :actorId AND u.role = 'DRIVER' AND u.is_active = 1
            """, nativeQuery = true)
    Optional<Driver> findActiveLogin(String tenantId, String actorId);
    List<Driver> findByUserIdOrderByNameAsc(String userId);
    Optional<Driver> findByIdAndUserId(String id, String userId);
}
