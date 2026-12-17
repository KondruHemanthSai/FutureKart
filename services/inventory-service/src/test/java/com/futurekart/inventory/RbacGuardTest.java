package com.futurekart.inventory;

import com.futurekart.inventory.security.RbacGuard;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class RbacGuardTest {
    @Test
    void missingOrUnknownRoleIsDeniedEvenIfPermissionHeaderIsForged() {
        assertFalse(RbacGuard.hasPermission(null, "inventory:edit", "inventory:edit"));
        assertFalse(RbacGuard.hasPermission("OWNER", "inventory:edit", "inventory:edit"));
    }

    @Test
    void explicitAdminAndRolePermissionsAreHonored() {
        assertTrue(RbacGuard.hasPermission("ADMIN", null, "inventory:edit"));
        assertTrue(RbacGuard.hasPermission("WAREHOUSE_STAFF", "inventory:view,inventory:edit", "inventory:edit"));
        assertFalse(RbacGuard.hasPermission("ACCOUNTANT", "inventory:view", "inventory:edit"));
    }
}
