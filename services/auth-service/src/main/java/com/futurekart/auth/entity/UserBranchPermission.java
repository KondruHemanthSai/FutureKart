package com.futurekart.auth.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "user_branch_permissions")
public class UserBranchPermission {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "tenant_id", nullable = false, length = 36)
    @JsonProperty("tenant_id")
    private String tenantId;

    @Column(name = "user_id", nullable = false, length = 36)
    @JsonProperty("user_id")
    private String userId;

    @Column(name = "branch_id", nullable = false, length = 36)
    @JsonProperty("branch_id")
    private String branchId;

    @Column(name = "branch_role", nullable = false, length = 32)
    @JsonProperty("branch_role")
    private String branchRole;

    @Column(name = "permissions_json", columnDefinition = "TEXT")
    @JsonProperty("permissions_json")
    private String permissionsJson;

    @Column(name = "created_at", nullable = false, length = 40)
    @JsonProperty("created_at")
    private String createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getBranchId() { return branchId; }
    public void setBranchId(String branchId) { this.branchId = branchId; }
    public String getBranchRole() { return branchRole; }
    public void setBranchRole(String branchRole) { this.branchRole = branchRole; }
    public String getPermissionsJson() { return permissionsJson; }
    public void setPermissionsJson(String permissionsJson) { this.permissionsJson = permissionsJson; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
