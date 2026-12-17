package com.futurekart.auth.service;

import com.futurekart.auth.entity.UserAccount;
import com.futurekart.auth.security.RolePermissions;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.Date;
import java.util.HexFormat;
import java.util.List;

@Component
public class JwtService {

    public static final long ACCESS_TOKEN_TTL_SECONDS = 900;

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private final SecretKey secretKey;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public JwtService(
            @Value("${jwt.secret}") String secret) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("JWT_SECRET must be configured");
        }
        this.secretKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    public String generateToken(String userId, String email, String fullName) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(userId)
                .claim("email", email)
                .claim("fullName", fullName != null ? fullName : "")
                .claim("tenantId", userId)
                .claim("role", RolePermissions.ADMIN)
                .claim("permissions", RolePermissions.permissionsFor(RolePermissions.ADMIN))
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(ACCESS_TOKEN_TTL_SECONDS, ChronoUnit.SECONDS)))
                .signWith(secretKey)
                .compact();
    }

    public String generateAccessToken(UserAccount user, List<String> permissions) {
        Instant now = Instant.now();
        String role = RolePermissions.normalizeRole(user.getRole());
        List<String> effectivePerms = permissions != null ? permissions : RolePermissions.permissionsFor(role);
        return Jwts.builder()
                .subject(user.getId())
                .claim("email", user.getEmail())
                .claim("fullName", user.getFullName() != null ? user.getFullName() : "")
                .claim("tenantId", user.getTenantId())
                .claim("role", role)
                .claim("branchId", user.getBranchId() != null ? user.getBranchId() : "")
                .claim("emailVerified", user.isEmailVerified())
                .claim("permissions", effectivePerms)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(ACCESS_TOKEN_TTL_SECONDS, ChronoUnit.SECONDS)))
                .signWith(secretKey)
                .compact();
    }

    public String generateOpaqueToken() {
        byte[] bytes = new byte[36];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public String hashPassword(String rawPassword) {
        return passwordEncoder.encode(rawPassword);
    }

    public boolean verifyPassword(String rawPassword, String storedHash) {
        if (storedHash == null || rawPassword == null) return false;
        if (storedHash.startsWith("$2a$") || storedHash.startsWith("$2b$") || storedHash.startsWith("$2y$")) {
            return passwordEncoder.matches(rawPassword, storedHash);
        }
        return storedHash.equals(sha256Hex(rawPassword));
    }

    public boolean needsRehash(String storedHash) {
        return storedHash != null && !storedHash.startsWith("$2");
    }

    public static String sha256Hex(String raw) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
