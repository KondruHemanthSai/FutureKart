package com.futurekart.gateway;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class RbacPolicyTest {
    @Test
    void permitsOnlyStaffDeskActionsForAdmins() {
        assertTrue(RbacPolicy.allows("/api/portal/returns", HttpMethod.GET, "ADMIN", List.of()));
        assertTrue(RbacPolicy.allows("/api/portal/tickets/ticket-1/reply", HttpMethod.PATCH, "ADMIN", List.of()));
        assertFalse(RbacPolicy.allows("/api/portal/returns", HttpMethod.POST, "ADMIN", List.of()));
        assertFalse(RbacPolicy.allows("/api/portal/me/summary", HttpMethod.GET, "ADMIN", List.of()));
        assertFalse(RbacPolicy.allows("/api/portal/tickets", HttpMethod.GET, "MANAGER", List.of("dashboard:view")));
    }

    @Test
    void enforcesReadAndWritePermissionsSeparately() {
        assertTrue(RbacPolicy.allows("/api/orders", HttpMethod.GET, "MANAGER", List.of("orders:view")));
        assertFalse(RbacPolicy.allows("/api/orders", HttpMethod.POST, "ACCOUNTANT", List.of("orders:view")));
        assertTrue(RbacPolicy.allows("/api/invoices", HttpMethod.POST, "ACCOUNTANT", List.of("billing:create")));
    }

    @Test
    void driversMayUseOnlyTheirOwnPortalRoutes() {
        List<String> permissions = List.of("logistics:driver", "orders:view", "dashboard:view");
        assertTrue(RbacPolicy.allows("/api/driver/me/parcels", HttpMethod.GET, "DRIVER", permissions));
        assertFalse(RbacPolicy.allows("/api/drivers", HttpMethod.GET, "DRIVER", permissions));
        assertFalse(RbacPolicy.allows("/api/vehicles", HttpMethod.GET, "DRIVER", permissions));
        assertFalse(RbacPolicy.allows("/api/orders", HttpMethod.GET, "DRIVER", permissions));
        assertFalse(RbacPolicy.allows("/api/notifications", HttpMethod.GET, "DRIVER", permissions));
    }

    @Test
    void rejectsUnknownRoleMissingPermissionsAndUnmappedRoutes() {
        assertFalse(RbacPolicy.allows("/api/orders", HttpMethod.GET, "UNASSIGNED", List.of("orders:view")));
        assertFalse(RbacPolicy.allows("/api/orders", HttpMethod.GET, "MANAGER", List.of()));
        assertFalse(RbacPolicy.allows("/api/not-mapped", HttpMethod.GET, "ADMIN", List.of()));
    }
}
