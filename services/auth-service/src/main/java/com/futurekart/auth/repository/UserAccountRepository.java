package com.futurekart.auth.repository;

import com.futurekart.auth.entity.UserAccount;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserAccountRepository extends JpaRepository<UserAccount, String> {
    Optional<UserAccount> findByEmailIgnoreCase(String email);
    List<UserAccount> findByTenantIdOrderByCreatedAtAsc(String tenantId);
}
