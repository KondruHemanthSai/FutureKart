package com.futurekart.inventory.security;

import java.util.Arrays;
import java.util.Set;

/**
 * Lightweight header-based permission helper for downstream domain services.
 */
public final class RbacGuard {

    private static final Set<String> VALID_ROLES = Set.of(
            "ADMIN", "MANAGER", "ACCOUNTANT", "WAREHOUSE_STAFF", "DRIVER"
    );

    private RbacGuard() {}

    public static boolean hasPermission(String role, String permissionsHeader, String required) {
        if (role == null || role.isBlank() || required == null || required.isBlank()) {
            return false;
        }
        String normalizedRole = role.trim().toUpperCase();
        if (!VALID_ROLES.contains(normalizedRole)) {
            return false;
        }
        if ("ADMIN".equals(normalizedRole)) {
            return true;
        }
        if (permissionsHeader == null || permissionsHeader.isBlank()) {
            return false;
        }
        return Arrays.stream(permissionsHeader.split(","))
                .map(String::trim)
                .anyMatch(p -> p.equals(required));
    }
}
