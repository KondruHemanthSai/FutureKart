package com.futurekart.gateway;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class JwtAuthGlobalFilterTest {
    private static final String SECRET = "local-test-secret-is-long-enough-for-hs256";
    private static final String SERVICE_TOKEN = "unit-test-service-token-long-enough";
    private SecretKey key;
    private JwtAuthGlobalFilter filter;

    @BeforeEach
    void setUp() {
        key = Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8));
        filter = new JwtAuthGlobalFilter(SECRET, SERVICE_TOKEN);
    }

    @Test
    void rejectsLegacyIdentifierOnlyDriverTokens() {
        String token = token("driver-1", "tenant-1", "DRIVER", false);
        MockServerWebExchange exchange = exchange(token);

        filter.filter(exchange, ignored -> Mono.empty()).block();

        assertEquals(HttpStatus.UNAUTHORIZED, exchange.getResponse().getStatusCode());
    }

    @Test
    void replacesCallerSuppliedIdentityHeadersWithVerifiedClaims() {
        String token = token("actor-1", "tenant-1", "MANAGER", true);
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/orders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .header("X-User-Id", "spoofed-tenant")
                        .header("X-Actor-Id", "spoofed-actor")
                        .header("X-User-Role", "ADMIN")
                        .build()
        );
        AtomicReference<ServerWebExchange> forwarded = new AtomicReference<>();

        filter.filter(exchange, next -> {
            forwarded.set(next);
            return Mono.empty();
        }).block();

        assertNotNull(forwarded.get());
        assertEquals("tenant-1", forwarded.get().getRequest().getHeaders().getFirst("X-User-Id"));
        assertEquals("actor-1", forwarded.get().getRequest().getHeaders().getFirst("X-Actor-Id"));
        assertEquals("MANAGER", forwarded.get().getRequest().getHeaders().getFirst("X-User-Role"));
        assertEquals(SERVICE_TOKEN, forwarded.get().getRequest().getHeaders().getFirst("X-Service-Token"));
        assertEquals(1, forwarded.get().getRequest().getHeaders().get("X-User-Role").size());
    }

    @Test
    void rejectsSignedTokensWithoutRole() {
        String token = Jwts.builder()
                .subject("actor-1")
                .claim("tenantId", "tenant-1")
                .issuedAt(Date.from(Instant.now()))
                .expiration(Date.from(Instant.now().plusSeconds(60)))
                .signWith(key)
                .compact();
        MockServerWebExchange exchange = exchange(token);

        filter.filter(exchange, ignored -> Mono.empty()).block();

        assertEquals(HttpStatus.UNAUTHORIZED, exchange.getResponse().getStatusCode());
    }

    @Test
    void deniesAuthenticatedRoleWithoutRoutePermission() {
        String token = token("actor-1", "tenant-1", "MANAGER", true);
        MockServerWebExchange exchange = MockServerWebExchange.from(MockServerHttpRequest.post("/api/orders")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .build());

        filter.filter(exchange, ignored -> Mono.empty()).block();

        assertEquals(HttpStatus.FORBIDDEN, exchange.getResponse().getStatusCode());
    }

    @Test
    void deniesUnmappedApiRoutesByDefault() {
        String token = token("actor-1", "tenant-1", "MANAGER", true);
        MockServerWebExchange exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/api/unclassified")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .build());

        filter.filter(exchange, ignored -> Mono.empty()).block();

        assertEquals(HttpStatus.FORBIDDEN, exchange.getResponse().getStatusCode());
    }

    @Test
    void driverCanUseOwnPortalButCannotManageFleet() {
        String token = token("driver-1", "tenant-1", "DRIVER", true);
        MockServerWebExchange allowed = MockServerWebExchange.from(MockServerHttpRequest.get("/api/driver/me/parcels")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token).build());
        AtomicReference<ServerWebExchange> forwarded = new AtomicReference<>();
        filter.filter(allowed, next -> { forwarded.set(next); return Mono.empty(); }).block();
        assertNotNull(forwarded.get());

        MockServerWebExchange denied = MockServerWebExchange.from(MockServerHttpRequest.get("/api/drivers")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token).build());
        filter.filter(denied, ignored -> Mono.empty()).block();
        assertEquals(HttpStatus.FORBIDDEN, denied.getResponse().getStatusCode());
    }

    private MockServerWebExchange exchange(String token) {
        return MockServerWebExchange.from(MockServerHttpRequest.get("/api/orders")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .build());
    }

    private String token(String subject, String tenant, String role, boolean includeEmailVerified) {
        var builder = Jwts.builder()
                .subject(subject)
                .claim("tenantId", tenant)
                .claim("email", "driver@example.test")
                .claim("role", role)
                .claim("permissions", "DRIVER".equals(role)
                        ? List.of("orders:view", "logistics:driver")
                        : List.of("orders:view"))
                .issuedAt(Date.from(Instant.now()))
                .expiration(Date.from(Instant.now().plusSeconds(60)));
        if (includeEmailVerified) builder.claim("emailVerified", true);
        return builder.signWith(key).compact();
    }
}
