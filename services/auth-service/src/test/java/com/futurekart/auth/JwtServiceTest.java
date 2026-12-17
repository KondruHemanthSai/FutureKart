package com.futurekart.auth;

import com.futurekart.auth.service.JwtService;
import com.futurekart.auth.entity.UserAccount;
import com.futurekart.auth.security.RolePermissions;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {

    @Test
    void generatesAndVerifiesTokenAndBcryptAndLegacySha256() {
        String secret = "unit-test-only-hmac-key-with-minimum-length";
        JwtService svc = new JwtService(secret);

        String token = svc.generateToken("user-123", "test@futurekart.com", "Test User");
        assertNotNull(token);

        Claims claims = Jwts.parser()
                .verifyWith(Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8)))
                .build()
                .parseSignedClaims(token)
                .getPayload();

        assertEquals("user-123", claims.getSubject());
        assertEquals("test@futurekart.com", claims.get("email", String.class));
        assertEquals("Test User", claims.get("fullName", String.class));

        String bcrypt = svc.hashPassword("Demo@1234");
        assertTrue(bcrypt.startsWith("$2"));
        assertTrue(svc.verifyPassword("Demo@1234", bcrypt));
        assertFalse(svc.verifyPassword("wrong", bcrypt));
        assertFalse(svc.needsRehash(bcrypt));

        String legacy = JwtService.sha256Hex("Demo@1234");
        assertTrue(svc.verifyPassword("Demo@1234", legacy));
        assertTrue(svc.needsRehash(legacy));
    }

    @Test
    void accessTokenCarriesCurrentRolePermissionsAndShortExpiry() {
        String secret = "unit-test-only-hmac-key-with-minimum-length";
        JwtService svc = new JwtService(secret);
        UserAccount user = new UserAccount();
        user.setId("user-123");
        user.setTenantId("tenant-1");
        user.setEmail("driver@futurekart.test");
        user.setRole(RolePermissions.DRIVER);
        user.setEmailVerified(true);

        Instant before = Instant.now();
        String token = svc.generateAccessToken(user, RolePermissions.permissionsFor(user.getRole()));
        Claims claims = Jwts.parser()
                .verifyWith(Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8)))
                .build()
                .parseSignedClaims(token)
                .getPayload();

        assertEquals("DRIVER", claims.get("role", String.class));
        assertEquals(List.of("logistics:driver"), claims.get("permissions", List.class));
        assertTrue(claims.getExpiration().toInstant().isAfter(before.plusSeconds(JwtService.ACCESS_TOKEN_TTL_SECONDS - 5)));
        assertTrue(claims.getExpiration().toInstant().isBefore(before.plusSeconds(JwtService.ACCESS_TOKEN_TTL_SECONDS + 5)));
    }
}
