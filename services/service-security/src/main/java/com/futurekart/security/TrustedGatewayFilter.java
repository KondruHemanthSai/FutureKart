package com.futurekart.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Set;

/** Rejects direct API calls that did not pass through the trusted gateway. */
public final class TrustedGatewayFilter extends OncePerRequestFilter {
    private static final Set<String> PUBLIC_PATHS = Set.of(
            "/api/auth/signin", "/api/auth/signup", "/api/auth/refresh",
            "/api/auth/verify-email", "/api/auth/forgot-password", "/api/auth/reset-password",
            "/api/auth/health", "/api/health", "/health"
    );
    private final byte[] expectedToken;

    public TrustedGatewayFilter(String expectedToken) {
        if (expectedToken == null || expectedToken.isBlank()) {
            throw new IllegalStateException("SERVICE_TRUST_TOKEN must be configured for domain services");
        }
        this.expectedToken = expectedToken.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path = request.getRequestURI();
        if (!path.startsWith("/api/") || isPublicPath(path) || "OPTIONS".equalsIgnoreCase(request.getMethod())) {
            chain.doFilter(request, response);
            return;
        }

        String supplied = request.getHeader("X-Service-Token");
        if (supplied == null || !MessageDigest.isEqual(
                expectedToken, supplied.getBytes(StandardCharsets.UTF_8))) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType("application/json");
            response.getWriter().write("{\"error\":\"Request must pass through the trusted API gateway\"}");
            return;
        }
        chain.doFilter(request, response);
    }

    private boolean isPublicPath(String path) {
        return PUBLIC_PATHS.contains(path)
                || path.startsWith("/api/quotations/shared/")
                || path.startsWith("/api/invoices/shared/")
                || path.startsWith("/api/shipments/track/")
                || path.startsWith("/api/portal/public/")
                || path.startsWith("/api/accounting/payment-links/pay/")
                || path.equals("/api/accounting/webhooks/payment");
    }
}
