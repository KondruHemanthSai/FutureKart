package com.futurekart.auth.service;

import com.futurekart.auth.entity.Branch;
import com.futurekart.auth.entity.BusinessProfile;
import com.futurekart.auth.entity.UserAccount;
import com.futurekart.auth.repository.BranchRepository;
import com.futurekart.auth.repository.BusinessProfileRepository;
import com.futurekart.auth.security.RolePermissions;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Ensures every tenant has a baseline BusinessProfile and Headquarters Branch,
 * and formats user payloads uniformly across controllers.
 */
@Service
public class TenantInitService {

    private final BusinessProfileRepository businessRepo;
    private final BranchRepository branchRepo;

    public TenantInitService(BusinessProfileRepository businessRepo, BranchRepository branchRepo) {
        this.businessRepo = businessRepo;
        this.branchRepo = branchRepo;
    }

    @Transactional
    public BusinessProfile ensureTenantSetup(String tenantId, String companyName, String email) {
        String now = Instant.now().toString();
        BusinessProfile business = businessRepo.findByTenantId(tenantId).orElseGet(() -> {
            BusinessProfile bp = new BusinessProfile();
            bp.setId(UUID.randomUUID().toString());
            bp.setTenantId(tenantId);
            bp.setCompanyName(companyName != null && !companyName.isBlank() ? companyName : "FutureKart Store");
            bp.setLegalName(bp.getCompanyName());
            bp.setEmail(email);
            bp.setCreatedAt(now);
            bp.setUpdatedAt(now);
            return businessRepo.save(bp);
        });

        List<Branch> existingBranches = branchRepo.findByTenantIdOrderByHeadquartersDescNameAsc(tenantId);
        if (existingBranches.isEmpty()) {
            Branch hq = new Branch();
            hq.setId(UUID.randomUUID().toString());
            hq.setTenantId(tenantId);
            hq.setCode("HQ-01");
            hq.setName("Main Headquarters");
            hq.setBranchType("HQ");
            hq.setEmail(email);
            hq.setHeadquarters(true);
            hq.setActive(true);
            hq.setCreatedAt(now);
            hq.setUpdatedAt(now);
            branchRepo.save(hq);
        }

        return business;
    }

    public Map<String, Object> toUserDto(UserAccount u) {
        String role = RolePermissions.normalizeRole(u.getRole());
        return Map.ofEntries(
                Map.entry("id", u.getId()),
                Map.entry("tenant_id", u.getTenantId()),
                Map.entry("email", u.getEmail()),
                Map.entry("full_name", u.getFullName() != null ? u.getFullName() : ""),
                Map.entry("role", role),
                Map.entry("branch_id", u.getBranchId() != null ? u.getBranchId() : ""),
                Map.entry("is_active", u.isActive()),
                Map.entry("email_verified", u.isEmailVerified()),
                Map.entry("permissions", RolePermissions.permissionsFor(role)),
                Map.entry("last_login_at", u.getLastLoginAt() != null ? u.getLastLoginAt() : ""),
                Map.entry("created_at", u.getCreatedAt() != null ? u.getCreatedAt() : "")
        );
    }
}
