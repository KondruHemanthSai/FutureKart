package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "shipment_history")
public class ShipmentHistory {
    @Id @Column(length = 36) private String id;
    @Column(name = "shipment_id", nullable = false, length = 36) @JsonProperty("shipment_id") private String shipmentId;
    @Column(nullable = false, length = 30) private String status;
    @Column(length = 150) private String location;
    @Column(columnDefinition = "TEXT") private String notes;
    @Column(name = "created_at", nullable = false, length = 40) @JsonProperty("created_at") private String createdAt;

    public String getId() { return id; } public void setId(String id) { this.id = id; }
    public String getShipmentId() { return shipmentId; } public void setShipmentId(String shipmentId) { this.shipmentId = shipmentId; }
    public String getStatus() { return status; } public void setStatus(String status) { this.status = status; }
    public String getLocation() { return location; } public void setLocation(String location) { this.location = location; }
    public String getNotes() { return notes; } public void setNotes(String notes) { this.notes = notes; }
    public String getCreatedAt() { return createdAt; } public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
