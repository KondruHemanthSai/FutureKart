package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@org.hibernate.annotations.DynamicUpdate
@Table(name = "drivers")
public class Driver {
    @Column(name = "account_id", length = 36) @JsonProperty("account_id") private String accountId;
    @Column(name = "assigned_vehicle_id", length = 36) @JsonProperty("assigned_vehicle_id") private String assignedVehicleId;

    public String getAccountId() { return accountId; }
    public void setAccountId(String accountId) { this.accountId = accountId; }
    public String getAssignedVehicleId() { return assignedVehicleId; }
    public void setAssignedVehicleId(String assignedVehicleId) { this.assignedVehicleId = assignedVehicleId; }
    @Id @Column(length = 36) private String id;
    @Column(name = "user_id", nullable = false, length = 36) @JsonProperty("user_id") private String userId;
    @Column(nullable = false, length = 150) private String name;
    @Column(nullable = false, length = 40) private String phone;
    @Column(length = 255) private String email;
    @Column(name = "emergency_contact", length = 80) @JsonProperty("emergency_contact") private String emergencyContact;
    @Column(name = "license_number", nullable = false, length = 60) @JsonProperty("license_number") private String licenseNumber;
    @Column(name = "license_type", nullable = false, length = 40) @JsonProperty("license_type") private String licenseType = "LMV";
    @Column(name = "license_expiry", length = 20) @JsonProperty("license_expiry") private String licenseExpiry;
    @Column(name = "availability_status", nullable = false, length = 24) @JsonProperty("availability_status") private String availabilityStatus = "AVAILABLE";
    @Column(columnDefinition = "TEXT") private String notes;
    @Column(name = "created_at", nullable = false, length = 40) @JsonProperty("created_at") private String createdAt;
    @Column(name = "updated_at", nullable = false, length = 40) @JsonProperty("updated_at") private String updatedAt;

    public String getId() { return id; } public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; } public void setUserId(String userId) { this.userId = userId; }
    public String getName() { return name; } public void setName(String name) { this.name = name; }
    public String getPhone() { return phone; } public void setPhone(String phone) { this.phone = phone; }
    public String getEmail() { return email; } public void setEmail(String email) { this.email = email; }
    public String getEmergencyContact() { return emergencyContact; } public void setEmergencyContact(String emergencyContact) { this.emergencyContact = emergencyContact; }
    public String getLicenseNumber() { return licenseNumber; } public void setLicenseNumber(String licenseNumber) { this.licenseNumber = licenseNumber; }
    public String getLicenseType() { return licenseType; } public void setLicenseType(String licenseType) { this.licenseType = licenseType; }
    public String getLicenseExpiry() { return licenseExpiry; } public void setLicenseExpiry(String licenseExpiry) { this.licenseExpiry = licenseExpiry; }
    public String getAvailabilityStatus() { return availabilityStatus; } public void setAvailabilityStatus(String availabilityStatus) { this.availabilityStatus = availabilityStatus; }
    public String getNotes() { return notes; } public void setNotes(String notes) { this.notes = notes; }
    public String getCreatedAt() { return createdAt; } public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getUpdatedAt() { return updatedAt; } public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
}
