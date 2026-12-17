package com.futurekart.gateway;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class JwtAuthGlobalFilter implements GlobalFilter, Ordered {

    private static final Set<String> PUBLIC_PATHS = Set.of(
            "/api/auth/signin",
            "/api/auth/signup",
            "/api/auth/refresh",
            "/api/auth/verify-email",
            "/api/auth/forgot-password",
            "/api/auth/reset-password",
            "/api/auth/health",
            "/api/health",
            "/health"
    );

    private final SecretKey secretKey;
    private final String serviceTrustToken;

    public JwtAuthGlobalFilter(
            @Value("${jwt.secret}") String secret,
            @Value("${service-trust.token}") String serviceTrustToken) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("JWT_SECRET must be configured");
        }
        if (serviceTrustToken == null || serviceTrustToken.isBlank()) {
            throw new IllegalStateException("SERVICE_TRUST_TOKEN must be configured");
        }
        this.secretKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.serviceTrustToken = serviceTrustToken;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        String path = request.getURI().getPath();

        if (request.getMethod() == HttpMethod.OPTIONS
                || PUBLIC_PATHS.contains(path)
                || path.startsWith("/api/quotations/shared/")
                || path.startsWith("/api/invoices/shared/")
                || path.startsWith("/api/shipments/track/")
                || path.startsWith("/api/portal/public/")
                || path.startsWith("/api/accounting/payment-links/pay/")
                || path.equals("/api/accounting/webhooks/payment")) {
            return chain.filter(exchange);
        }

        String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
            return exchange.getResponse().setComplete();
        }

        try {
            String token = authHeader.substring(7);
            Claims claims = Jwts.parser()
                    .verifyWith(secretKey)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();

            String actorId = claims.getSubject();
            if (actorId == null || actorId.isBlank()) {
                exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                return exchange.getResponse().setComplete();
            }
            String tenantId = claims.get("tenantId", String.class);
            if (tenantId == null || tenantId.isBlank()) {
                tenantId = actorId;
            }
            String email = claims.get("email", String.class);
            String role = claims.get("role", String.class);
            if (role == null || role.isBlank()) {
                exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                return exchange.getResponse().setComplete();
            }
            // Legacy driver tokens minted by identifier-only login lack this claim.
            // Reject them immediately rather than waiting for their expiration.
            if ("DRIVER".equalsIgnoreCase(role) && claims.get("emailVerified") == null) {
                exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                return exchange.getResponse().setComplete();
            }
            // Customer portal tokens were minted from an email/phone lookup alone.
            // Reject them until a credential-backed customer login is available.
            if ("CUSTOMER".equalsIgnoreCase(role) && claims.get("emailVerified") == null) {
                exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                return exchange.getResponse().setComplete();
            }
            List<String> permissionClaims = List.of();
            Object claimedPermissions = claims.get("permissions");
            if (claimedPermissions instanceof List<?> list) {
                permissionClaims = list.stream().map(String::valueOf).toList();
            }
            if (!RbacPolicy.allows(path, request.getMethod(), role, permissionClaims)) {
                exchange.getResponse().setStatusCode(HttpStatus.FORBIDDEN);
                return exchange.getResponse().setComplete();
            }
            String branchId = claims.get("branchId", String.class);
            String permsHeader = "";
            permsHeader = permissionClaims.stream().collect(Collectors.joining(","));

            String authenticatedTenantId = tenantId != null ? tenantId : "";
            String authenticatedEmail = email != null ? email : "";
            String authenticatedRole = role;
            String authenticatedPermissions = permsHeader;
            ServerHttpRequest mutated = request.mutate().headers(headers -> {
                headers.remove("X-User-Id");
                headers.remove("X-Actor-Id");
                headers.remove("X-User-Email");
                headers.remove("X-User-Role");
                headers.remove("X-Branch-Id");
                headers.remove("X-User-Permissions");
                headers.remove("X-Service-Token");
                headers.set("X-User-Id", authenticatedTenantId);
                headers.set("X-Actor-Id", actorId);
                headers.set("X-User-Email", authenticatedEmail);
                headers.set("X-User-Role", authenticatedRole);
                headers.set("X-Branch-Id", branchId != null ? branchId : "");
                headers.set("X-User-Permissions", authenticatedPermissions);
                headers.set("X-Service-Token", serviceTrustToken);
            }).build();

            return chain.filter(exchange.mutate().request(mutated).build());
        } catch (Exception ex) {
            exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
            return exchange.getResponse().setComplete();
        }
    }

    @Override
    public int getOrder() {
        return -1;
    }
}
