package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "vehicles")
public class Vehicle {
    @Id @Column(length = 36) private String id;
    @Column(name = "user_id", nullable = false, length = 36) @JsonProperty("user_id") private String userId;
    @Column(name = "registration_number", nullable = false, length = 40) @JsonProperty("registration_number") private String registrationNumber;
    @Column(name = "make_model", length = 120) @JsonProperty("make_model") private String makeModel;
    @Column(name = "vehicle_type", nullable = false, length = 32) @JsonProperty("vehicle_type") private String vehicleType = "VAN";
    @Column(name = "capacity_kg", nullable = false) @JsonProperty("capacity_kg") private Double capacityKg = 500.0;
    @Column(name = "capacity_volume_cbm", nullable = false) @JsonProperty("capacity_volume_cbm") private Double capacityVolumeCbm = 5.0;
    @Column(name = "insurance_expiry", length = 20) @JsonProperty("insurance_expiry") private String insuranceExpiry;
    @Column(name = "fitness_expiry", length = 20) @JsonProperty("fitness_expiry") private String fitnessExpiry;
    @Column(name = "permit_expiry", length = 20) @JsonProperty("permit_expiry") private String permitExpiry;
    @Column(name = "availability_status", nullable = false, length = 24) @JsonProperty("availability_status") private String availabilityStatus = "AVAILABLE";
    @Column(columnDefinition = "TEXT") private String notes;
    @Column(name = "created_at", nullable = false, length = 40) @JsonProperty("created_at") private String createdAt;
    @Column(name = "updated_at", nullable = false, length = 40) @JsonProperty("updated_at") private String updatedAt;

    public String getId() { return id; } public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; } public void setUserId(String userId) { this.userId = userId; }
    public String getRegistrationNumber() { return registrationNumber; } public void setRegistrationNumber(String registrationNumber) { this.registrationNumber = registrationNumber; }
    public String getMakeModel() { return makeModel; } public void setMakeModel(String makeModel) { this.makeModel = makeModel; }
    public String getVehicleType() { return vehicleType; } public void setVehicleType(String vehicleType) { this.vehicleType = vehicleType; }
    public Double getCapacityKg() { return capacityKg; } public void setCapacityKg(Double capacityKg) { this.capacityKg = capacityKg; }
    public Double getCapacityVolumeCbm() { return capacityVolumeCbm; } public void setCapacityVolumeCbm(Double capacityVolumeCbm) { this.capacityVolumeCbm = capacityVolumeCbm; }
    public String getInsuranceExpiry() { return insuranceExpiry; } public void setInsuranceExpiry(String insuranceExpiry) { this.insuranceExpiry = insuranceExpiry; }
    public String getFitnessExpiry() { return fitnessExpiry; } public void setFitnessExpiry(String fitnessExpiry) { this.fitnessExpiry = fitnessExpiry; }
    public String getPermitExpiry() { return permitExpiry; } public void setPermitExpiry(String permitExpiry) { this.permitExpiry = permitExpiry; }
    public String getAvailabilityStatus() { return availabilityStatus; } public void setAvailabilityStatus(String availabilityStatus) { this.availabilityStatus = availabilityStatus; }
    public String getNotes() { return notes; } public void setNotes(String notes) { this.notes = notes; }
    public String getCreatedAt() { return createdAt; } public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getUpdatedAt() { return updatedAt; } public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
}
