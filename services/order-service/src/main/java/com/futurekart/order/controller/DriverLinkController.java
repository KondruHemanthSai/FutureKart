package com.futurekart.order.controller;

import com.futurekart.order.repository.DriverRepository;
import com.futurekart.order.repository.VehicleRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/drivers")
public class DriverLinkController {
    private final DriverRepository drivers;
    private final VehicleRepository vehicles;
    private final JdbcTemplate jdbc;

    public DriverLinkController(DriverRepository drivers, VehicleRepository vehicles, JdbcTemplate jdbc) {
        this.drivers = drivers;
        this.vehicles = vehicles;
        this.jdbc = jdbc;
    }

    public record Links(String account_id, String vehicle_id) {}

    @GetMapping("/linkable-accounts")
    public List<Map<String, Object>> linkableAccounts(
            @RequestHeader("X-User-Id") String tenant,
            @RequestHeader("X-Actor-Id") String actor
    ) {
        String branch = managerBranch(tenant, actor);
        return jdbc.queryForList("""
                SELECT u.id, u.full_name, u.email, d.id AS driver_id
                FROM demo_users u LEFT JOIN drivers d ON d.user_id = u.tenant_id AND d.account_id = u.id
                WHERE u.tenant_id = ? AND u.role = 'DRIVER' AND u.is_active = 1
                    AND (? IS NULL OR u.branch_id = ?)
                ORDER BY u.full_name, u.email
                """, tenant, branch, branch);
    }

    @PutMapping("/{driverId}/links")
    @Transactional
    public Map<String, Boolean> updateLinks(
            @RequestHeader("X-User-Id") String tenant,
            @RequestHeader("X-Actor-Id") String actor,
            @PathVariable String driverId,
            @RequestBody Links links
    ) {
        String branch = managerBranch(tenant, actor);
        var driver = drivers.findByIdAndUserId(driverId, tenant)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Driver profile not found"));
        if (branch != null && driver.getAccountId() != null && !isInBranch(tenant, driver.getAccountId(), branch)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This driver's account belongs to another branch");
        }
        if (links.account_id() != null && !Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM demo_users WHERE tenant_id = ? AND id = ?
                    AND role = 'DRIVER' AND is_active = 1 AND (? IS NULL OR branch_id = ?))
                """, Boolean.class, tenant, links.account_id(), branch, branch))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select an active driver account from your authorized scope");
        }
        if (links.vehicle_id() != null && vehicles.findByIdAndUserId(links.vehicle_id(), tenant).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select a vehicle from your organization");
        }
        if (branch != null && links.account_id() == null && links.vehicle_id() != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Link a branch driver account before assigning a vehicle");
        }
        driver.setAccountId(links.account_id());
        driver.setAssignedVehicleId(links.vehicle_id());
        driver.setUpdatedAt(java.time.Instant.now().toString());
        try {
            drivers.saveAndFlush(driver);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The account or vehicle is already assigned or no longer available");
        }
        return Map.of("saved", true);
    }

    private String managerBranch(String tenant, String actor) {
        var accounts = jdbc.queryForList("""
                SELECT role, branch_id FROM demo_users WHERE id = ? AND tenant_id = ? AND is_active = 1
                """, actor, tenant);
        if (!accounts.isEmpty()) {
            var account = accounts.getFirst();
            if ("ADMIN".equals(account.get("role"))) return null;
            if ("MANAGER".equals(account.get("role")) && account.get("branch_id") instanceof String branch
                    && !branch.isBlank()) return branch;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "An administrator or a manager with a primary branch is required");
    }

    private boolean isInBranch(String tenant, String account, String branch) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM demo_users WHERE tenant_id = ? AND id = ? AND branch_id = ?)
                """, Boolean.class, tenant, account, branch));
    }
}
