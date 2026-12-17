package com.futurekart.auth;

import com.futurekart.auth.security.RolePermissions;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class RolePermissionsTest {
    @Test
    void missingOrUnknownRolesFailClosed() {
        assertEquals(RolePermissions.UNASSIGNED, RolePermissions.normalizeRole(null));
        assertEquals(RolePermissions.UNASSIGNED, RolePermissions.normalizeRole("OWNER"));
        assertTrue(RolePermissions.permissionsFor("OWNER").isEmpty());
        assertFalse(RolePermissions.hasPermission(null, "users:manage"));
        assertFalse(RolePermissions.hasPermission("OWNER", "users:manage"));
    }

    @Test
    void knownRolesReceiveOnlyConfiguredPermissions() {
        assertTrue(RolePermissions.hasPermission("ADMIN", "users:manage"));
        assertTrue(RolePermissions.hasPermission("DRIVER", "logistics:driver"));
        assertFalse(RolePermissions.hasPermission("DRIVER", "logistics:manage"));
    }
}
