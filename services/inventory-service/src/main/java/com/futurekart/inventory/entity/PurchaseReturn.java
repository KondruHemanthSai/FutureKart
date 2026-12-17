package com.futurekart.inventory.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "purchase_returns")
public class PurchaseReturn {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "user_id", nullable = false, length = 36)
    @JsonProperty("user_id")
    private String userId;

    @Column(name = "return_number", nullable = false, length = 50)
    @JsonProperty("return_number")
    private String returnNumber;

    @Column(name = "po_id", length = 36)
    @JsonProperty("po_id")
    private String poId;

    @Column(name = "supplier_id", nullable = false, length = 36)
    @JsonProperty("supplier_id")
    private String supplierId;

    @Column(name = "supplier_name", nullable = false, length = 200)
    @JsonProperty("supplier_name")
    private String supplierName;

    @Column(name = "warehouse_id", length = 36)
    @JsonProperty("warehouse_id")
    private String warehouseId;

    @Column(name = "product_id", nullable = false, length = 36)
    @JsonProperty("product_id")
    private String productId;

    @Column(name = "product_name", nullable = false, length = 200)
    @JsonProperty("product_name")
    private String productName;

    @Column(nullable = false)
    private Integer quantity;

    @Column(name = "unit_cost", nullable = false)
    @JsonProperty("unit_cost")
    private Double unitCost;

    @Column(name = "total_amount", nullable = false)
    @JsonProperty("total_amount")
    private Double totalAmount;

    @Column(columnDefinition = "TEXT")
    private String reason;

    @Column(name = "created_at", nullable = false, length = 40)
    @JsonProperty("created_at")
    private String createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getReturnNumber() { return returnNumber; }
    public void setReturnNumber(String returnNumber) { this.returnNumber = returnNumber; }
    public String getPoId() { return poId; }
    public void setPoId(String poId) { this.poId = poId; }
    public String getSupplierId() { return supplierId; }
    public void setSupplierId(String supplierId) { this.supplierId = supplierId; }
    public String getSupplierName() { return supplierName; }
    public void setSupplierName(String supplierName) { this.supplierName = supplierName; }
    public String getWarehouseId() { return warehouseId; }
    public void setWarehouseId(String warehouseId) { this.warehouseId = warehouseId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public Double getUnitCost() { return unitCost; }
    public void setUnitCost(Double unitCost) { this.unitCost = unitCost; }
    public Double getTotalAmount() { return totalAmount; }
    public void setTotalAmount(Double totalAmount) { this.totalAmount = totalAmount; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
