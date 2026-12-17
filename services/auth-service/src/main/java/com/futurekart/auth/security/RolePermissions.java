package com.futurekart.auth.security;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Central RBAC role and permission registry for FutureKart.
 */
public final class RolePermissions {

    public static final String ADMIN = "ADMIN";
    public static final String MANAGER = "MANAGER";
    public static final String ACCOUNTANT = "ACCOUNTANT";
    public static final String WAREHOUSE_STAFF = "WAREHOUSE_STAFF";
    public static final String DRIVER = "DRIVER";
    public static final String CUSTOMER = "CUSTOMER";
    public static final String UNASSIGNED = "UNASSIGNED";

    public static final Set<String> VALID_ROLES = Set.of(
            ADMIN, MANAGER, ACCOUNTANT, WAREHOUSE_STAFF, DRIVER, CUSTOMER
    );

    private static final Map<String, List<String>> ROLE_MAP = Map.of(
            ADMIN, List.of(
                    "dashboard:view",
                    "inventory:view", "inventory:edit",
                    "orders:view", "orders:create", "orders:edit",
                    "billing:view", "billing:create",
                    "customers:view", "customers:edit",
                    "suppliers:view", "suppliers:edit",
                    "analytics:view",
                    "business:view", "business:edit",
                    "branches:manage",
                    "users:manage",
                    "logistics:manage"
            ),
            MANAGER, List.of(
                    "dashboard:view",
                    "inventory:view", "inventory:edit",
                    "orders:view", "orders:create", "orders:edit",
                    "billing:view", "billing:create",
                    "customers:view", "customers:edit",
                    "suppliers:view", "suppliers:edit",
                    "analytics:view",
                    "business:view",
                    "branches:manage",
                    "logistics:manage"
            ),
            ACCOUNTANT, List.of(
                    "dashboard:view",
                    "inventory:view",
                    "orders:view",
                    "billing:view", "billing:create",
                    "customers:view", "customers:edit",
                    "suppliers:view", "suppliers:edit",
                    "analytics:view",
                    "business:view"
            ),
            WAREHOUSE_STAFF, List.of(
                    "dashboard:view",
                    "inventory:view", "inventory:edit",
                    "orders:view",
                    "suppliers:view",
                    "logistics:manage"
            ),
            CUSTOMER, List.of("portal:self"),
            DRIVER, List.of(
                    "logistics:driver"
            )
    );

    private RolePermissions() {}

    public static String normalizeRole(String role) {
        if (role == null || role.isBlank()) return UNASSIGNED;
        String upper = role.trim().toUpperCase();
        return VALID_ROLES.contains(upper) ? upper : UNASSIGNED;
    }

    public static boolean isValidRole(String role) {
        return role != null && VALID_ROLES.contains(role.trim().toUpperCase());
    }

    public static List<String> permissionsFor(String role) {
        return ROLE_MAP.getOrDefault(normalizeRole(role), List.of());
    }

    public static boolean hasPermission(String role, String permission) {
        String normalized = normalizeRole(role);
        if (!VALID_ROLES.contains(normalized)) return false;
        if (ADMIN.equals(normalized)) return true;
        return permission != null && permissionsFor(normalized).contains(permission);
    }
}
