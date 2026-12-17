package com.futurekart.inventory.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "purchase_orders")
public class PurchaseOrder {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "user_id", nullable = false, length = 36)
    @JsonProperty("user_id")
    private String userId;

    @Column(name = "po_number", nullable = false, length = 40)
    @JsonProperty("po_number")
    private String poNumber;

    @Column(name = "supplier_id", nullable = false, length = 36)
    @JsonProperty("supplier_id")
    private String supplierId;

    @Column(name = "supplier_name", nullable = false, length = 200)
    @JsonProperty("supplier_name")
    private String supplierName;

    @Column(name = "warehouse_id", length = 36)
    @JsonProperty("warehouse_id")
    private String warehouseId;

    @Column(nullable = false, length = 24)
    private String status = "DRAFT"; // DRAFT | APPROVED | PARTIAL | RECEIVED | CANCELLED

    @Column(name = "expected_date", length = 20)
    @JsonProperty("expected_date")
    private String expectedDate;

    @Column(nullable = false)
    private Double subtotal = 0.0;

    @Column(name = "tax_amount", nullable = false)
    @JsonProperty("tax_amount")
    private Double taxAmount = 0.0;

    @Column(name = "total_amount", nullable = false)
    @JsonProperty("total_amount")
    private Double totalAmount = 0.0;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "approved_at", length = 40)
    @JsonProperty("approved_at")
    private String approvedAt;

    @Column(name = "created_at", nullable = false, length = 40)
    @JsonProperty("created_at")
    private String createdAt;

    @Column(name = "updated_at", nullable = false, length = 40)
    @JsonProperty("updated_at")
    private String updatedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getPoNumber() { return poNumber; }
    public void setPoNumber(String poNumber) { this.poNumber = poNumber; }
    public String getSupplierId() { return supplierId; }
    public void setSupplierId(String supplierId) { this.supplierId = supplierId; }
    public String getSupplierName() { return supplierName; }
    public void setSupplierName(String supplierName) { this.supplierName = supplierName; }
    public String getWarehouseId() { return warehouseId; }
    public void setWarehouseId(String warehouseId) { this.warehouseId = warehouseId; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getExpectedDate() { return expectedDate; }
    public void setExpectedDate(String expectedDate) { this.expectedDate = expectedDate; }
    public Double getSubtotal() { return subtotal; }
    public void setSubtotal(Double subtotal) { this.subtotal = subtotal; }
    public Double getTaxAmount() { return taxAmount; }
    public void setTaxAmount(Double taxAmount) { this.taxAmount = taxAmount; }
    public Double getTotalAmount() { return totalAmount; }
    public void setTotalAmount(Double totalAmount) { this.totalAmount = totalAmount; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getApprovedAt() { return approvedAt; }
    public void setApprovedAt(String approvedAt) { this.approvedAt = approvedAt; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
}
