package com.futurekart.auth.controller;

import com.futurekart.auth.entity.Branch;
import com.futurekart.auth.entity.BusinessProfile;
import com.futurekart.auth.repository.BranchRepository;
import com.futurekart.auth.repository.BusinessProfileRepository;
import com.futurekart.auth.security.RolePermissions;
import com.futurekart.auth.service.TenantInitService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api")
public class BusinessController {

    public record BusinessUpdateRequest(
            @NotBlank(message = "Company name is required") @Size(max = 200) String company_name,
            @Size(max = 200) String legal_name,
            @Size(max = 255) String tagline,
            String logo_url,
            @Size(max = 20) String brand_color,
            @Size(max = 255) String email,
            @Size(max = 40) String phone,
            @Size(max = 255) String website,
            @Size(max = 255) String address_line1,
            @Size(max = 255) String address_line2,
            @Size(max = 100) String city,
            @Size(max = 100) String state,
            @Size(max = 20) String postal_code,
            @Size(max = 100) String country,
            @Pattern(regexp = "^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$", message = "Invalid GSTIN format (e.g. 27AAPFU0939F1ZV)") String gstin,
            @Pattern(regexp = "^$|^[A-Z]{5}[0-9]{4}[A-Z]{1}$", message = "Invalid PAN format (e.g. AAPFU0939F)") String pan,
            @Size(max = 150) String bank_account_name,
            @Size(max = 150) String bank_name,
            @Size(max = 60) String bank_account_number,
            @Size(max = 30) String bank_ifsc,
            @Size(max = 120) String upi_id,
            @Size(max = 20) String financial_year,
            @Min(1) @Max(12) Integer fy_start_month,
            @Size(max = 10) String currency_code,
            @Size(max = 10) String currency_symbol,
            @Size(max = 64) String timezone,
            @Size(max = 20) String invoice_prefix
    ) {}

    public record BranchRequest(
            @NotBlank(message = "Branch code is required") @Size(max = 30) String code,
            @NotBlank(message = "Branch name is required") @Size(max = 150) String name,
            @Size(max = 32) String branch_type,
            @Size(max = 40) String phone,
            @Size(max = 255) String email,
            @Size(max = 255) String address,
            @Size(max = 100) String city,
            @Size(max = 100) String state,
            @Size(max = 20) String postal_code,
            @Size(max = 20) String gstin,
            Boolean is_headquarters
    ) {}

    private final BusinessProfileRepository businessRepo;
    private final BranchRepository branchRepo;
    private final TenantInitService tenantInitService;

    public BusinessController(
            BusinessProfileRepository businessRepo,
            BranchRepository branchRepo,
            TenantInitService tenantInitService
    ) {
        this.businessRepo = businessRepo;
        this.branchRepo = branchRepo;
        this.tenantInitService = tenantInitService;
    }

    @GetMapping("/business")
    public BusinessProfile getBusiness(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader(value = "X-User-Email", required = false) String email
    ) {
        return tenantInitService.ensureTenantSetup(tenantId, null, email);
    }

    @PutMapping("/business")
    @Transactional
    public ResponseEntity<?> updateBusiness(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader(value = "X-User-Email", required = false) String userEmail,
            @RequestHeader(value = "X-User-Role", defaultValue = "ADMIN") String callerRole,
            @Valid @RequestBody BusinessUpdateRequest body
    ) {
        if (!RolePermissions.hasPermission(callerRole, "business:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Insufficient permission to edit business settings"));
        }

        BusinessProfile bp = tenantInitService.ensureTenantSetup(tenantId, body.company_name(), userEmail);
        bp.setCompanyName(body.company_name().trim());
        bp.setLegalName(trimOrNull(body.legal_name()));
        bp.setTagline(trimOrNull(body.tagline()));
        bp.setLogoUrl(body.logo_url());
        if (body.brand_color() != null && !body.brand_color().isBlank()) bp.setBrandColor(body.brand_color().trim());
        bp.setEmail(trimOrNull(body.email()));
        bp.setPhone(trimOrNull(body.phone()));
        bp.setWebsite(trimOrNull(body.website()));
        bp.setAddressLine1(trimOrNull(body.address_line1()));
        bp.setAddressLine2(trimOrNull(body.address_line2()));
        bp.setCity(trimOrNull(body.city()));
        bp.setState(trimOrNull(body.state()));
        bp.setPostalCode(trimOrNull(body.postal_code()));
        if (body.country() != null && !body.country().isBlank()) bp.setCountry(body.country().trim());
        bp.setGstin(body.gstin() != null && !body.gstin().isBlank() ? body.gstin().trim().toUpperCase() : null);
        bp.setPan(body.pan() != null && !body.pan().isBlank() ? body.pan().trim().toUpperCase() : null);
        bp.setBankAccountName(trimOrNull(body.bank_account_name()));
        bp.setBankName(trimOrNull(body.bank_name()));
        bp.setBankAccountNumber(trimOrNull(body.bank_account_number()));
        bp.setBankIfsc(body.bank_ifsc() != null && !body.bank_ifsc().isBlank() ? body.bank_ifsc().trim().toUpperCase() : null);
        bp.setUpiId(trimOrNull(body.upi_id()));
        if (body.financial_year() != null && !body.financial_year().isBlank()) bp.setFinancialYear(body.financial_year().trim());
        if (body.fy_start_month() != null) bp.setFyStartMonth(body.fy_start_month());
        if (body.currency_code() != null && !body.currency_code().isBlank()) bp.setCurrencyCode(body.currency_code().trim().toUpperCase());
        if (body.currency_symbol() != null && !body.currency_symbol().isBlank()) bp.setCurrencySymbol(body.currency_symbol().trim());
        if (body.timezone() != null && !body.timezone().isBlank()) bp.setTimezone(body.timezone().trim());
        if (body.invoice_prefix() != null && !body.invoice_prefix().isBlank()) bp.setInvoicePrefix(body.invoice_prefix().trim().toUpperCase());
        bp.setUpdatedAt(Instant.now().toString());

        return ResponseEntity.ok(businessRepo.save(bp));
    }

    @GetMapping("/branches")
    public List<Branch> listBranches(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader(value = "X-User-Email", required = false) String email
    ) {
        tenantInitService.ensureTenantSetup(tenantId, null, email);
        return branchRepo.findByTenantIdOrderByHeadquartersDescNameAsc(tenantId);
    }

    @PostMapping("/branches")
    @Transactional
    public ResponseEntity<?> createBranch(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader(value = "X-User-Role", defaultValue = "ADMIN") String callerRole,
            @Valid @RequestBody BranchRequest body
    ) {
        if (!RolePermissions.hasPermission(callerRole, "branches:manage")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Insufficient permission to manage branches"));
        }

        String code = body.code().trim().toUpperCase();
        if (branchRepo.existsByTenantIdAndCodeIgnoreCase(tenantId, code)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Branch code already exists"));
        }

        String now = Instant.now().toString();
        boolean isHq = Boolean.TRUE.equals(body.is_headquarters());
        if (isHq) {
            clearExistingHq(tenantId);
        }

        Branch b = new Branch();
        b.setId(UUID.randomUUID().toString());
        b.setTenantId(tenantId);
        b.setCode(code);
        b.setName(body.name().trim());
        b.setBranchType(body.branch_type() != null && !body.branch_type().isBlank() ? body.branch_type().trim().toUpperCase() : "STORE");
        b.setPhone(trimOrNull(body.phone()));
        b.setEmail(trimOrNull(body.email()));
        b.setAddress(trimOrNull(body.address()));
        b.setCity(trimOrNull(body.city()));
        b.setState(trimOrNull(body.state()));
        b.setPostalCode(trimOrNull(body.postal_code()));
        b.setGstin(trimOrNull(body.gstin()));
        b.setHeadquarters(isHq);
        b.setActive(true);
        b.setCreatedAt(now);
        b.setUpdatedAt(now);

        return ResponseEntity.status(HttpStatus.CREATED).body(branchRepo.save(b));
    }

    @PutMapping("/branches/{id}")
    @Transactional
    public ResponseEntity<?> updateBranch(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader(value = "X-User-Role", defaultValue = "ADMIN") String callerRole,
            @Valid @RequestBody BranchRequest body
    ) {
        if (!RolePermissions.hasPermission(callerRole, "branches:manage")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Insufficient permission to update branches"));
        }

        Optional<Branch> opt = branchRepo.findByIdAndTenantId(id, tenantId);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Branch not found"));
        }

        Branch b = opt.get();
        boolean isHq = Boolean.TRUE.equals(body.is_headquarters());
        if (isHq && !b.isHeadquarters()) {
            clearExistingHq(tenantId);
        }

        b.setCode(body.code().trim().toUpperCase());
        b.setName(body.name().trim());
        if (body.branch_type() != null && !body.branch_type().isBlank()) b.setBranchType(body.branch_type().trim().toUpperCase());
        b.setPhone(trimOrNull(body.phone()));
        b.setEmail(trimOrNull(body.email()));
        b.setAddress(trimOrNull(body.address()));
        b.setCity(trimOrNull(body.city()));
        b.setState(trimOrNull(body.state()));
        b.setPostalCode(trimOrNull(body.postal_code()));
        b.setGstin(trimOrNull(body.gstin()));
        b.setHeadquarters(isHq);
        b.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(branchRepo.save(b));
    }

    @PatchMapping("/branches/{id}/status")
    @Transactional
    public ResponseEntity<?> toggleBranchStatus(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader(value = "X-User-Role", defaultValue = "ADMIN") String callerRole,
            @RequestBody Map<String, Boolean> body
    ) {
        if (!RolePermissions.hasPermission(callerRole, "branches:manage")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Insufficient permission"));
        }
        Optional<Branch> opt = branchRepo.findByIdAndTenantId(id, tenantId);
        if (opt.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Branch not found"));
        Branch b = opt.get();
        if (b.isHeadquarters() && Boolean.FALSE.equals(body.get("is_active"))) {
            return ResponseEntity.badRequest().body(Map.of("error", "Cannot deactivate the Headquarters branch"));
        }
        b.setActive(Boolean.TRUE.equals(body.get("is_active")));
        b.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(branchRepo.save(b));
    }

    private void clearExistingHq(String tenantId) {
        branchRepo.findByTenantIdOrderByHeadquartersDescNameAsc(tenantId).forEach(existing -> {
            if (existing.isHeadquarters()) {
                existing.setHeadquarters(false);
                branchRepo.save(existing);
            }
        });
    }

    private String trimOrNull(String v) {
        return (v != null && !v.isBlank()) ? v.trim() : null;
    }
}
