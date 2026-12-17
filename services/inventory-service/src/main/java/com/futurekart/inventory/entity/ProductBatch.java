package com.futurekart.inventory.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "product_batches")
public class ProductBatch {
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

    @Column(name = "batch_number", nullable = false, length = 60)
    @JsonProperty("batch_number")
    private String batchNumber;

    @Column(name = "mfg_date", length = 20)
    @JsonProperty("mfg_date")
    private String mfgDate;

    @Column(name = "expiry_date", length = 20)
    @JsonProperty("expiry_date")
    private String expiryDate;

    @Column(nullable = false)
    private Integer quantity = 0;

    @Column(name = "damaged_quantity", nullable = false)
    @JsonProperty("damaged_quantity")
    private Integer damagedQuantity = 0;

    @Column(name = "expired_quantity", nullable = false)
    @JsonProperty("expired_quantity")
    private Integer expiredQuantity = 0;

    @Column(name = "cost_price", nullable = false)
    @JsonProperty("cost_price")
    private Double costPrice = 0.0;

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
    public String getBatchNumber() { return batchNumber; }
    public void setBatchNumber(String batchNumber) { this.batchNumber = batchNumber; }
    public String getMfgDate() { return mfgDate; }
    public void setMfgDate(String mfgDate) { this.mfgDate = mfgDate; }
    public String getExpiryDate() { return expiryDate; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate; }
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public Integer getDamagedQuantity() { return damagedQuantity; }
    public void setDamagedQuantity(Integer damagedQuantity) { this.damagedQuantity = damagedQuantity; }
    public Integer getExpiredQuantity() { return expiredQuantity; }
    public void setExpiredQuantity(Integer expiredQuantity) { this.expiredQuantity = expiredQuantity; }
    public Double getCostPrice() { return costPrice; }
    public void setCostPrice(Double costPrice) { this.costPrice = costPrice; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
