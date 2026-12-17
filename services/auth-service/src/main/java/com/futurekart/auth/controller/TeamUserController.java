package com.futurekart.auth.controller;

import com.futurekart.auth.entity.UserAccount;
import com.futurekart.auth.entity.UserBranchPermission;
import com.futurekart.auth.entity.UserProfile;
import com.futurekart.auth.repository.BranchRepository;
import com.futurekart.auth.repository.UserAccountRepository;
import com.futurekart.auth.repository.UserBranchPermissionRepository;
import com.futurekart.auth.repository.UserProfileRepository;
import com.futurekart.auth.security.RolePermissions;
import com.futurekart.auth.service.AuthTokenService;
import com.futurekart.auth.service.JwtService;
import com.futurekart.auth.service.TenantInitService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/users")
public class TeamUserController {

    public record CreateTeamUserRequest(
            @NotBlank(message = "Email is required") @Email String email,
            @Size(max = 100) String password,
            @NotBlank(message = "Full name is required") @Size(max = 150) String full_name,
            @NotBlank(message = "Role is required") String role,
            String branch_id,
            boolean invite
    ) {}

    public record UpdateTeamUserRequest(
            @NotBlank(message = "Full name is required") @Size(max = 150) String full_name,
            @NotBlank(message = "Role is required") String role,
            String branch_id
    ) {}

    public record ToggleStatusRequest(
            @NotNull(message = "is_active is required") Boolean is_active
    ) {}

    public record BranchAssignmentRequest(
            @NotBlank String branch_id,
            @NotBlank String branch_role
    ) {}

    private final UserAccountRepository userRepo;
    private final UserProfileRepository profileRepo;
    private final BranchRepository branchRepo;
    private final UserBranchPermissionRepository branchPermRepo;
    private final JwtService jwtService;
    private final AuthTokenService tokenService;
    private final TenantInitService tenantInitService;

    public TeamUserController(
            UserAccountRepository userRepo,
            UserProfileRepository profileRepo,
            BranchRepository branchRepo,
            UserBranchPermissionRepository branchPermRepo,
            JwtService jwtService,
            AuthTokenService tokenService,
            TenantInitService tenantInitService
    ) {
        this.userRepo = userRepo;
        this.profileRepo = profileRepo;
        this.branchRepo = branchRepo;
        this.branchPermRepo = branchPermRepo;
        this.jwtService = jwtService;
        this.tokenService = tokenService;
        this.tenantInitService = tenantInitService;
    }

    @GetMapping
    public ResponseEntity<?> listUsers(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader(value = "X-User-Role", defaultValue = "ADMIN") String callerRole
    ) {
        if (!RolePermissions.hasPermission(callerRole, "users:manage")
                && !RolePermissions.MANAGER.equalsIgnoreCase(callerRole)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Insufficient permission to view team users"));
        }

        List<UserBranchPermission> allPerms = branchPermRepo.findByTenantId(tenantId);
        Map<String, List<UserBranchPermission>> permsByUser = new HashMap<>();
        for (UserBranchPermission p : allPerms) {
            permsByUser.computeIfAbsent(p.getUserId(), k -> new ArrayList<>()).add(p);
        }

        List<Map<String, Object>> result = userRepo.findByTenantIdOrderByCreatedAtAsc(tenantId).stream()
                .map(u -> {
                    Map<String, Object> dto = new LinkedHashMap<>(tenantInitService.toUserDto(u));
                    dto.put("branch_assignments", permsByUser.getOrDefault(u.getId(), List.of()));
                    return dto;
                })
                .toList();
        return ResponseEntity.ok(result);
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> createUser(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader(value = "X-User-Role", defaultValue = "ADMIN") String callerRole,
            @Valid @RequestBody CreateTeamUserRequest body
    ) {
        if (!RolePermissions.hasPermission(callerRole, "users:manage")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only administrators can create team users"));
        }
        if (!RolePermissions.isValidRole(body.role()) || RolePermissions.CUSTOMER.equals(RolePermissions.normalizeRole(body.role()))) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid role. Allowed: ADMIN, MANAGER, ACCOUNTANT, WAREHOUSE_STAFF, DRIVER"));
        }
        String role = RolePermissions.normalizeRole(body.role());
        if (body.invite() && !RolePermissions.DRIVER.equals(role)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invitations are available for driver accounts"));
        }
        if (!body.invite() && (body.password() == null || body.password().isBlank() || body.password().length() < 6)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Password must be 6-100 characters"));
        }
        String email = body.email().trim().toLowerCase();
        if (userRepo.findByEmailIgnoreCase(email).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Email is already registered"));
        }
        if (body.branch_id() != null && !body.branch_id().isBlank()
                && branchRepo.findByIdAndTenantId(body.branch_id(), tenantId).isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid branch ID for this organization"));
        }

        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();

        UserAccount u = new UserAccount();
        u.setId(id);
        u.setTenantId(tenantId);
        u.setEmail(email);
        u.setPasswordHash(jwtService.hashPassword(body.invite() ? jwtService.generateOpaqueToken() : body.password()));
        u.setFullName(body.full_name().trim());
        u.setRole(role);
        u.setBranchId(body.branch_id() != null && !body.branch_id().isBlank() ? body.branch_id() : null);
        u.setActive(!body.invite());
        u.setEmailVerified(!body.invite());
        u.setEmailVerifiedAt(body.invite() ? null : now);
        u.setCreatedAt(now);
        userRepo.save(u);

        UserProfile p = new UserProfile();
        p.setId(id);
        p.setEmail(email);
        p.setFullName(u.getFullName());
        p.setBusinessName("FutureKart Team");
        p.setCreatedAt(now);
        p.setUpdatedAt(now);
        profileRepo.save(p);

        Map<String, Object> result = new LinkedHashMap<>(tenantInitService.toUserDto(u));
        if (body.invite()) result.put("invitation_token", tokenService.issueToken(id, AuthTokenService.TYPE_DRIVER_INVITE, 24, null));
        return ResponseEntity.status(HttpStatus.CREATED).body(result);
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<?> updateUser(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader(value = "X-User-Role", defaultValue = "ADMIN") String callerRole,
            @Valid @RequestBody UpdateTeamUserRequest body
    ) {
        if (!RolePermissions.hasPermission(callerRole, "users:manage")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only administrators can modify team roles"));
        }
        if (!RolePermissions.isValidRole(body.role()) || RolePermissions.CUSTOMER.equals(RolePermissions.normalizeRole(body.role()))) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid role"));
        }

        Optional<UserAccount> opt = userRepo.findById(id);
        if (opt.isEmpty() || !tenantId.equals(opt.get().getTenantId())) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Team user not found"));
        }

        UserAccount u = opt.get();
        if (RolePermissions.CUSTOMER.equals(u.getRole())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Customer accounts cannot be changed to staff roles"));
        }
        String previousRole = RolePermissions.normalizeRole(u.getRole());
        String previousBranchId = u.getBranchId();
        u.setFullName(body.full_name().trim());
        u.setRole(RolePermissions.normalizeRole(body.role()));
        u.setBranchId(body.branch_id() != null && !body.branch_id().isBlank() ? body.branch_id() : null);
        userRepo.save(u);
        if (!previousRole.equals(u.getRole()) || !Objects.equals(previousBranchId, u.getBranchId())) {
            tokenService.revokeAllForUser(id, AuthTokenService.TYPE_REFRESH);
        }

        return ResponseEntity.ok(tenantInitService.toUserDto(u));
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public ResponseEntity<?> toggleStatus(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader(value = "X-Actor-Id", required = false) String actorId,
            @RequestHeader(value = "X-User-Role", defaultValue = "ADMIN") String callerRole,
            @Valid @RequestBody ToggleStatusRequest body
    ) {
        if (!RolePermissions.hasPermission(callerRole, "users:manage")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only administrators can activate/deactivate users"));
        }
        if (id.equals(actorId) && !body.is_active()) {
            return ResponseEntity.badRequest().body(Map.of("error", "You cannot deactivate your own active session"));
        }

        Optional<UserAccount> opt = userRepo.findById(id);
        if (opt.isEmpty() || !tenantId.equals(opt.get().getTenantId())) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Team user not found"));
        }

        UserAccount u = opt.get();
        u.setActive(body.is_active());
        userRepo.save(u);
        if (!body.is_active()) {
            tokenService.revokeAllForUser(id, AuthTokenService.TYPE_REFRESH);
            tokenService.revokeAllForUser(id, AuthTokenService.TYPE_DRIVER_INVITE);
            tokenService.revokeAllForUser(id, AuthTokenService.TYPE_CUSTOMER_INVITE);
        }
        return ResponseEntity.ok(tenantInitService.toUserDto(u));
    }

    @PutMapping("/{id}/branches")
    @Transactional
    public ResponseEntity<?> assignBranches(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader(value = "X-User-Role", defaultValue = "ADMIN") String callerRole,
            @Valid @RequestBody List<BranchAssignmentRequest> assignments
    ) {
        if (!RolePermissions.hasPermission(callerRole, "users:manage")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only administrators can assign branch permissions"));
        }

        Optional<UserAccount> opt = userRepo.findById(id);
        if (opt.isEmpty() || !tenantId.equals(opt.get().getTenantId())) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Team user not found"));
        }

        branchPermRepo.deleteByUserId(id);
        String now = Instant.now().toString();
        List<UserBranchPermission> saved = new ArrayList<>();
        for (BranchAssignmentRequest req : assignments) {
            if (branchRepo.findByIdAndTenantId(req.branch_id(), tenantId).isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Unknown branch: " + req.branch_id()));
            }
            UserBranchPermission perm = new UserBranchPermission();
            perm.setId(UUID.randomUUID().toString());
            perm.setTenantId(tenantId);
            perm.setUserId(id);
            perm.setBranchId(req.branch_id());
            perm.setBranchRole(RolePermissions.normalizeRole(req.branch_role()));
            perm.setCreatedAt(now);
            saved.add(branchPermRepo.save(perm));
        }

        tokenService.revokeAllForUser(id, AuthTokenService.TYPE_REFRESH);

        return ResponseEntity.ok(saved);
    }
}
