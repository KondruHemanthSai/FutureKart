package com.futurekart.gateway;

import org.springframework.http.HttpMethod;

import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Deny-by-default API permission map. Permissions are read from the signed JWT,
 * never from caller-supplied headers.
 */
final class RbacPolicy {

    private static final Set<String> VALID_ROLES = Set.of(
            "ADMIN", "MANAGER", "ACCOUNTANT", "WAREHOUSE_STAFF", "DRIVER", "CUSTOMER"
    );

    private RbacPolicy() {}

    static boolean allows(String path, HttpMethod method, String role, List<String> permissions) {
        if (path == null || method == null || role == null) return false;
        String normalizedRole = role.trim().toUpperCase(Locale.ROOT);
        if (!VALID_ROLES.contains(normalizedRole)) return false;

        List<String> required = requiredPermissions(path, method, normalizedRole);
        if (required == null) return false;
        if (required.isEmpty() || "ADMIN".equals(normalizedRole)) return true;
        if (permissions == null) return false;
        return required.stream().anyMatch(permissions::contains);
    }

    /** A null result means the API path has no explicit authorization policy. */
    private static List<String> requiredPermissions(String path, HttpMethod method, String role) {
        boolean read = HttpMethod.GET.equals(method) || HttpMethod.HEAD.equals(method);

        if (path.equals("/api/auth/me") || path.equals("/api/auth/logout")
                || path.startsWith("/api/auth/sessions")
                || path.equals("/api/auth/change-password")
                || path.equals("/api/profiles/me")) {
            return List.of();
        }
        if (under(path, "/api/driver/me")) {
            return "DRIVER".equals(role) ? List.of("logistics:driver") : null;
        }
        if ("DRIVER".equals(role)) return null;
        if ("CUSTOMER".equals(role)) {
            if (read && (path.equals("/api/portal/me/summary") || path.matches("/api/portal/me/invoices/[^/]+"))) {
                return List.of("portal:self");
            }
            if ((read || HttpMethod.POST.equals(method))
                    && Set.of("/api/portal/returns", "/api/portal/tickets", "/api/portal/feedback").contains(path)) {
                return List.of("portal:self");
            }
            return null;
        }
        if (read && (path.equals("/api/portal/returns") || path.equals("/api/portal/tickets"))
                || HttpMethod.PATCH.equals(method) && (path.matches("/api/portal/returns/[^/]+/decide")
                    || path.matches("/api/portal/tickets/[^/]+/reply"))) {
            return "ADMIN".equals(role) ? List.of("users:manage") : null;
        }
        if (under(path, "/api/users")) {
            if (read && "MANAGER".equals(role)) return List.of("users:manage", "dashboard:view");
            return List.of("users:manage");
        }
        if (under(path, "/api/business")) {
            return List.of(read ? "business:view" : "business:edit");
        }
        if (under(path, "/api/branches")) return List.of("branches:manage");

        if (under(path, "/api/customers")) {
            return List.of(read ? "customers:view" : "customers:edit");
        }
        if (under(path, "/api/suppliers")) {
            return List.of(read ? "suppliers:view" : "suppliers:edit");
        }
        if (under(path, "/api/purchases")) {
            return read ? List.of("inventory:view", "suppliers:view")
                    : List.of("inventory:edit", "suppliers:edit");
        }
        if (under(path, "/api/products") || under(path, "/api/categories")
                || under(path, "/api/inventory") || under(path, "/api/warehouses")) {
            return List.of(read ? "inventory:view" : "inventory:edit");
        }
        if (under(path, "/api/orders") || under(path, "/api/quotations")) {
            if (read) return List.of("orders:view");
            if (HttpMethod.POST.equals(method)) return List.of("orders:create", "orders:edit");
            return List.of("orders:edit");
        }
        if (under(path, "/api/invoices") || under(path, "/api/payments")
                || under(path, "/api/accounting")) {
            return List.of(read ? "billing:view" : "billing:create");
        }
        if (under(path, "/api/drivers") || under(path, "/api/vehicles")
                || under(path, "/api/shipments") || under(path, "/api/logistics")) {
            return List.of("logistics:manage");
        }
        if (under(path, "/api/analytics")) return List.of("analytics:view");
        if (under(path, "/api/productivity")) {
            return List.of("dashboard:view");
        }
        if (under(path, "/api/notifications")) return List.of("dashboard:view");
        return null;
    }

    private static boolean under(String path, String base) {
        return path.equals(base) || path.startsWith(base + "/");
    }
}
