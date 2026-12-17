package com.futurekart.auth.controller;

import com.futurekart.auth.entity.AuthToken;
import com.futurekart.auth.entity.UserAccount;
import com.futurekart.auth.entity.UserProfile;
import com.futurekart.auth.repository.UserAccountRepository;
import com.futurekart.auth.repository.UserProfileRepository;
import com.futurekart.auth.security.RolePermissions;
import com.futurekart.auth.service.AuthTokenService;
import com.futurekart.auth.service.JwtService;
import com.futurekart.auth.service.TenantInitService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api")
public class AuthController {

    public record SignInRequest(
            @NotBlank(message = "Email is required") @Email(message = "Invalid email address") String email,
            @NotBlank(message = "Password is required") String password
    ) {}

    public record SignUpRequest(
            @NotBlank(message = "Email is required") @Email(message = "Invalid email address") String email,
            @NotBlank(message = "Password is required") @Size(min = 6, max = 100, message = "Password must be 6-100 characters") String password,
            @Size(max = 150, message = "Full name cannot exceed 150 characters") String full_name,
            @Size(max = 200, message = "Business name cannot exceed 200 characters") String business_name
    ) {}

    public record RefreshRequest(
            @NotBlank(message = "Refresh token is required") String refresh_token
    ) {}

    public record VerifyEmailRequest(
            @NotBlank(message = "Verification token is required") String token
    ) {}

    public record ForgotPasswordRequest(
            @NotBlank(message = "Email is required") @Email(message = "Invalid email address") String email
    ) {}

    public record ResetPasswordRequest(
            @NotBlank(message = "Reset token is required") String token,
            @NotBlank(message = "New password is required") @Size(min = 6, max = 100, message = "Password must be 6-100 characters") String new_password
    ) {}

    public record ChangePasswordRequest(
            @NotBlank(message = "Current password is required") String current_password,
            @NotBlank(message = "New password is required") @Size(min = 6, max = 100, message = "Password must be 6-100 characters") String new_password
    ) {}

    public record ProfileUpdateRequest(
            @NotBlank(message = "Full name is required") @Size(max = 150) String full_name,
            @Size(max = 200) String business_name
    ) {}

    private final UserAccountRepository userRepo;
    private final UserProfileRepository profileRepo;
    private final JwtService jwtService;
    private final AuthTokenService tokenService;
    private final TenantInitService tenantInitService;

    public AuthController(
            UserAccountRepository userRepo,
            UserProfileRepository profileRepo,
            JwtService jwtService,
            AuthTokenService tokenService,
            TenantInitService tenantInitService
    ) {
        this.userRepo = userRepo;
        this.profileRepo = profileRepo;
        this.jwtService = jwtService;
        this.tokenService = tokenService;
        this.tenantInitService = tenantInitService;
    }

    @GetMapping("/auth/health")
    public Map<String, Object> health() {
        return Map.of("status", "ok", "service", "auth-service");
    }

    @PostMapping("/auth/signin")
    @Transactional
    public ResponseEntity<?> signIn(
            @Valid @RequestBody SignInRequest body,
            @RequestHeader(value = "User-Agent", required = false) String userAgent
    ) {
        String email = body.email().trim().toLowerCase();
        Optional<UserAccount> opt = userRepo.findByEmailIgnoreCase(email);
        if (opt.isEmpty() || !jwtService.verifyPassword(body.password(), opt.get().getPasswordHash())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid email or password"));
        }

        UserAccount user = opt.get();
        if (!user.isActive()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                    "error", "Your account is deactivated. Please contact your administrator."
            ));
        }

        if (jwtService.needsRehash(user.getPasswordHash())) {
            user.setPasswordHash(jwtService.hashPassword(body.password()));
        }
        if (user.getTenantId() == null) {
            user.setTenantId(user.getId());
        }
        user.setLastLoginAt(Instant.now().toString());
        userRepo.save(user);

        if (!RolePermissions.CUSTOMER.equals(user.getRole())) {
            tenantInitService.ensureTenantSetup(user.getTenantId(), null, user.getEmail());
        }

        return ResponseEntity.ok(issueSessionPayload(user, userAgent));
    }

    @PostMapping("/auth/signup")
    @Transactional
    public ResponseEntity<?> signUp(
            @Valid @RequestBody SignUpRequest body,
            @RequestHeader(value = "User-Agent", required = false) String userAgent
    ) {
        String email = body.email().trim().toLowerCase();
        String fullName = body.full_name() != null && !body.full_name().isBlank() ? body.full_name().trim() : "Store Manager";
        String businessName = body.business_name() != null && !body.business_name().isBlank()
                ? body.business_name().trim()
                : fullName + "'s Business";

        if (userRepo.findByEmailIgnoreCase(email).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Account already exists"));
        }

        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();

        UserAccount user = new UserAccount();
        user.setId(id);
        user.setTenantId(id);
        user.setEmail(email);
        user.setPasswordHash(jwtService.hashPassword(body.password()));
        user.setFullName(fullName);
        user.setRole(RolePermissions.ADMIN);
        user.setActive(true);
        user.setEmailVerified(false);
        user.setLastLoginAt(now);
        user.setCreatedAt(now);
        userRepo.save(user);

        UserProfile profile = new UserProfile();
        profile.setId(id);
        profile.setEmail(email);
        profile.setFullName(fullName);
        profile.setBusinessName(businessName);
        profile.setCreatedAt(now);
        profile.setUpdatedAt(now);
        profileRepo.save(profile);

        tenantInitService.ensureTenantSetup(id, businessName, email);

        String verifyToken = tokenService.issueToken(id, AuthTokenService.TYPE_EMAIL_VERIFY, 24, userAgent);
        Map<String, Object> payload = new LinkedHashMap<>(issueSessionPayload(user, userAgent));
        payload.put("verification_required", true);
        payload.put("dev_verification_token", verifyToken);
        return ResponseEntity.status(HttpStatus.CREATED).body(payload);
    }

    @PostMapping("/auth/refresh")
    @Transactional
    public ResponseEntity<?> refresh(
            @Valid @RequestBody RefreshRequest body,
            @RequestHeader(value = "User-Agent", required = false) String userAgent
    ) {
        Optional<AuthToken> optTok = tokenService.findValidToken(body.refresh_token(), AuthTokenService.TYPE_REFRESH);
        if (optTok.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid or expired refresh token"));
        }

        AuthToken oldToken = optTok.get();
        Optional<UserAccount> optUser = userRepo.findById(oldToken.getUserId());
        if (optUser.isEmpty() || !optUser.get().isActive()) {
            tokenService.revokeToken(oldToken);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Account unavailable or deactivated"));
        }

        tokenService.revokeToken(oldToken);
        return ResponseEntity.ok(issueSessionPayload(optUser.get(), userAgent));
    }

    @PostMapping("/auth/logout")
    @Transactional
    public ResponseEntity<?> logout(
            @RequestHeader(value = "X-Actor-Id", required = false) String actorId,
            @RequestHeader(value = "X-User-Id", required = false) String userId,
            @RequestParam(value = "all", defaultValue = "false") boolean revokeAll,
            @RequestBody(required = false) Map<String, String> body
    ) {
        String targetUserId = resolveActorId(actorId, userId);
        if (revokeAll && targetUserId != null) {
            tokenService.revokeAllForUser(targetUserId, AuthTokenService.TYPE_REFRESH);
        } else if (body != null && body.get("refresh_token") != null) {
            tokenService.findValidToken(body.get("refresh_token"), AuthTokenService.TYPE_REFRESH)
                    .ifPresent(tokenService::revokeToken);
        }
        return ResponseEntity.ok(Map.of("message", "Signed out cleanly"));
    }

    @GetMapping("/auth/sessions")
    public ResponseEntity<?> listSessions(
            @RequestHeader(value = "X-Actor-Id", required = false) String actorId,
            @RequestHeader("X-User-Id") String userId
    ) {
        String id = resolveActorId(actorId, userId);
        List<Map<String, Object>> sessions = tokenService.activeRefreshSessions(id).stream()
                .map(t -> Map.<String, Object>of(
                        "id", t.getId(),
                        "user_agent", t.getUserAgent() != null ? t.getUserAgent() : "Web Browser",
                        "created_at", t.getCreatedAt(),
                        "expires_at", t.getExpiresAt()
                ))
                .toList();
        return ResponseEntity.ok(sessions);
    }

    @DeleteMapping("/auth/sessions/{id}")
    public ResponseEntity<?> revokeSession(
            @PathVariable String id,
            @RequestHeader(value = "X-Actor-Id", required = false) String actorId,
            @RequestHeader("X-User-Id") String userId
    ) {
        String target = resolveActorId(actorId, userId);
        if (!tokenService.revokeSessionById(id, target)) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Session not found"));
        }
        return ResponseEntity.ok(Map.of("message", "Session revoked"));
    }

    @PostMapping("/auth/verify-email/request")
    @Transactional
    public ResponseEntity<?> requestEmailVerification(
            @RequestHeader(value = "X-Actor-Id", required = false) String actorId,
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "User-Agent", required = false) String userAgent
    ) {
        String id = resolveActorId(actorId, userId);
        UserAccount user = userRepo.findById(id).orElse(null);
        if (user == null) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        if (user.isEmailVerified()) return ResponseEntity.ok(Map.of("message", "Email is already verified", "email_verified", true));

        tokenService.revokeAllForUser(id, AuthTokenService.TYPE_EMAIL_VERIFY);
        String verifyToken = tokenService.issueToken(id, AuthTokenService.TYPE_EMAIL_VERIFY, 24, userAgent);
        return ResponseEntity.ok(Map.of(
                "message", "Verification token generated",
                "dev_verification_token", verifyToken
        ));
    }

    @PostMapping("/auth/verify-email")
    @Transactional
    public ResponseEntity<?> verifyEmail(@Valid @RequestBody VerifyEmailRequest body) {
        Optional<AuthToken> optTok = tokenService.findValidToken(body.token(), AuthTokenService.TYPE_EMAIL_VERIFY);
        if (optTok.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid or expired verification token"));
        }

        AuthToken tok = optTok.get();
        UserAccount user = userRepo.findById(tok.getUserId()).orElse(null);
        if (user == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }

        user.setEmailVerified(true);
        user.setEmailVerifiedAt(Instant.now().toString());
        userRepo.save(user);
        tokenService.revokeToken(tok);

        return ResponseEntity.ok(Map.of(
                "message", "Email verified successfully",
                "user", tenantInitService.toUserDto(user)
        ));
    }

    @PostMapping("/auth/forgot-password")
    public ResponseEntity<?> forgotPassword(@Valid @RequestBody ForgotPasswordRequest body) {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
                "error", "Password recovery requires verified email delivery. Contact your organization administrator."
        ));
    }

    @PostMapping("/auth/reset-password")
    @Transactional
    public ResponseEntity<?> resetPassword(@Valid @RequestBody ResetPasswordRequest body) {
        Optional<AuthToken> optTok = tokenService.lockInvitation(body.token(), AuthTokenService.TYPE_DRIVER_INVITE)
                .or(() -> tokenService.lockInvitation(body.token(), AuthTokenService.TYPE_CUSTOMER_INVITE));
        if (optTok.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid or expired invitation"));
        }

        AuthToken tok = optTok.get();
        UserAccount user = userRepo.findById(tok.getUserId()).orElse(null);
        String expectedRole = AuthTokenService.TYPE_CUSTOMER_INVITE.equals(tok.getTokenType())
                ? RolePermissions.CUSTOMER : RolePermissions.DRIVER;
        if (user == null || user.isActive() || !expectedRole.equals(user.getRole())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid or expired invitation"));
        }
        if (body.new_password().length() < 12) {
            return ResponseEntity.badRequest().body(Map.of("error", "Use at least 12 characters for your password"));
        }

        user.setPasswordHash(jwtService.hashPassword(body.new_password()));
        user.setActive(true);
        userRepo.save(user);
        tokenService.revokeToken(tok);
        tokenService.revokeAllForUser(user.getId(), AuthTokenService.TYPE_REFRESH);

        return ResponseEntity.ok(Map.of("message", "Account activated. Sign in with your new password."));
    }

    @PostMapping("/auth/change-password")
    @Transactional
    public ResponseEntity<?> changePassword(
            @RequestHeader(value = "X-Actor-Id", required = false) String actorId,
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody ChangePasswordRequest body
    ) {
        String id = resolveActorId(actorId, userId);
        UserAccount user = userRepo.findById(id).orElse(null);
        if (user == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }
        if (!jwtService.verifyPassword(body.current_password(), user.getPasswordHash())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Current password is incorrect"));
        }
        user.setPasswordHash(jwtService.hashPassword(body.new_password()));
        userRepo.save(user);
        return ResponseEntity.ok(Map.of("message", "Password updated successfully"));
    }

    @GetMapping("/auth/me")
    public ResponseEntity<?> me(
            @RequestHeader(value = "X-Actor-Id", required = false) String actorId,
            @RequestHeader("X-User-Id") String userId
    ) {
        String id = resolveActorId(actorId, userId);
        Optional<UserAccount> opt = userRepo.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }
        if (!opt.get().isActive()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Account deactivated"));
        }
        return ResponseEntity.ok(Map.of("user", tenantInitService.toUserDto(opt.get())));
    }

    @GetMapping("/profiles/me")
    public ResponseEntity<?> getProfile(
            @RequestHeader(value = "X-Actor-Id", required = false) String actorId,
            @RequestHeader("X-User-Id") String userId
    ) {
        String id = resolveActorId(actorId, userId);
        Optional<UserProfile> opt = profileRepo.findById(id);
        if (opt.isPresent()) {
            return ResponseEntity.ok(opt.get());
        }
        return userRepo.findById(id)
                .map(u -> {
                    UserProfile p = new UserProfile();
                    p.setId(u.getId());
                    p.setEmail(u.getEmail());
                    p.setFullName(u.getFullName());
                    p.setBusinessName("FutureKart Store");
                    return ResponseEntity.ok(p);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/profiles/me")
    @Transactional
    public ResponseEntity<?> updateProfile(
            @RequestHeader(value = "X-Actor-Id", required = false) String actorId,
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody ProfileUpdateRequest body
    ) {
        String id = resolveActorId(actorId, userId);
        String now = Instant.now().toString();
        UserProfile p = profileRepo.findById(id).orElseGet(() -> {
            UserProfile fresh = new UserProfile();
            fresh.setId(id);
            fresh.setCreatedAt(now);
            userRepo.findById(id).ifPresent(u -> fresh.setEmail(u.getEmail()));
            return fresh;
        });

        p.setFullName(body.full_name().trim());
        if (body.business_name() != null) {
            p.setBusinessName(body.business_name().trim());
        }
        p.setUpdatedAt(now);
        profileRepo.save(p);

        userRepo.findById(id).ifPresent(u -> {
            u.setFullName(p.getFullName());
            userRepo.save(u);
        });

        return ResponseEntity.ok(p);
    }

    private Map<String, Object> issueSessionPayload(UserAccount user, String userAgent) {
        String role = RolePermissions.normalizeRole(user.getRole());
        List<String> perms = RolePermissions.permissionsFor(role);
        String accessToken = jwtService.generateAccessToken(user, perms);
        String refreshToken = tokenService.issueToken(user.getId(), AuthTokenService.TYPE_REFRESH, 24 * 14, userAgent);
        return Map.of(
                "token", accessToken,
                "refresh_token", refreshToken,
                "expires_in", JwtService.ACCESS_TOKEN_TTL_SECONDS,
                "user", tenantInitService.toUserDto(user)
        );
    }

    private String resolveActorId(String actorId, String userId) {
        return (actorId != null && !actorId.isBlank()) ? actorId : userId;
    }
}
