package com.futurekart.inventory.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "grn_items")
public class GrnItem {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "grn_id", nullable = false, length = 36)
    @JsonProperty("grn_id")
    private String grnId;

    @Column(name = "po_item_id", nullable = false, length = 36)
    @JsonProperty("po_item_id")
    private String poItemId;

    @Column(name = "product_id", nullable = false, length = 36)
    @JsonProperty("product_id")
    private String productId;

    @Column(name = "product_name", nullable = false, length = 200)
    @JsonProperty("product_name")
    private String productName;

    @Column(name = "received_qty", nullable = false)
    @JsonProperty("received_qty")
    private Integer receivedQty;

    @Column(name = "batch_number", length = 60)
    @JsonProperty("batch_number")
    private String batchNumber;

    @Column(name = "expiry_date", length = 20)
    @JsonProperty("expiry_date")
    private String expiryDate;

    @Column(name = "unit_cost", nullable = false)
    @JsonProperty("unit_cost")
    private Double unitCost;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getGrnId() { return grnId; }
    public void setGrnId(String grnId) { this.grnId = grnId; }
    public String getPoItemId() { return poItemId; }
    public void setPoItemId(String poItemId) { this.poItemId = poItemId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }
    public Integer getReceivedQty() { return receivedQty; }
    public void setReceivedQty(Integer receivedQty) { this.receivedQty = receivedQty; }
    public String getBatchNumber() { return batchNumber; }
    public void setBatchNumber(String batchNumber) { this.batchNumber = batchNumber; }
    public String getExpiryDate() { return expiryDate; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate; }
    public Double getUnitCost() { return unitCost; }
    public void setUnitCost(Double unitCost) { this.unitCost = unitCost; }
}
