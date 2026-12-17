package com.futurekart.inventory.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "stock_movements")
public class StockMovement {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "user_id", nullable = false, length = 36)
    @JsonProperty("user_id")
    private String userId;

    @Column(name = "product_id", nullable = false, length = 36)
    @JsonProperty("product_id")
    private String productId;

    @Column(name = "warehouse_id", length = 36)
    @JsonProperty("warehouse_id")
    private String warehouseId;

    @Column(name = "batch_id", length = 36)
    @JsonProperty("batch_id")
    private String batchId;

    @Column(name = "movement_type", nullable = false, length = 32)
    @JsonProperty("movement_type")
    private String movementType;

    @Column(name = "quantity_delta", nullable = false)
    @JsonProperty("quantity_delta")
    private Integer quantityDelta;

    @Column(name = "balance_after", nullable = false)
    @JsonProperty("balance_after")
    private Integer balanceAfter;

    @Column(name = "unit_cost", nullable = false)
    @JsonProperty("unit_cost")
    private Double unitCost = 0.0;

    @Column(name = "reference_type", length = 40)
    @JsonProperty("reference_type")
    private String referenceType;

    @Column(name = "reference_no", length = 80)
    @JsonProperty("reference_no")
    private String referenceNo;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_at", nullable = false, length = 40)
    @JsonProperty("created_at")
    private String createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getWarehouseId() { return warehouseId; }
    public void setWarehouseId(String warehouseId) { this.warehouseId = warehouseId; }
    public String getBatchId() { return batchId; }
    public void setBatchId(String batchId) { this.batchId = batchId; }
    public String getMovementType() { return movementType; }
    public void setMovementType(String movementType) { this.movementType = movementType; }
    public Integer getQuantityDelta() { return quantityDelta; }
    public void setQuantityDelta(Integer quantityDelta) { this.quantityDelta = quantityDelta; }
    public Integer getBalanceAfter() { return balanceAfter; }
    public void setBalanceAfter(Integer balanceAfter) { this.balanceAfter = balanceAfter; }
    public Double getUnitCost() { return unitCost; }
    public void setUnitCost(Double unitCost) { this.unitCost = unitCost; }
    public String getReferenceType() { return referenceType; }
    public void setReferenceType(String referenceType) { this.referenceType = referenceType; }
    public String getReferenceNo() { return referenceNo; }
    public void setReferenceNo(String referenceNo) { this.referenceNo = referenceNo; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
