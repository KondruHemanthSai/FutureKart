package com.futurekart.inventory.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "purchase_order_items")
public class PurchaseOrderItem {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "po_id", nullable = false, length = 36)
    @JsonProperty("po_id")
    private String poId;

    @Column(name = "product_id", nullable = false, length = 36)
    @JsonProperty("product_id")
    private String productId;

    @Column(name = "product_name", nullable = false, length = 200)
    @JsonProperty("product_name")
    private String productName;

    @Column(name = "ordered_qty", nullable = false)
    @JsonProperty("ordered_qty")
    private Integer orderedQty;

    @Column(name = "received_qty", nullable = false)
    @JsonProperty("received_qty")
    private Integer receivedQty = 0;

    @Column(name = "unit_cost", nullable = false)
    @JsonProperty("unit_cost")
    private Double unitCost;

    @Column(name = "tax_rate", nullable = false)
    @JsonProperty("tax_rate")
    private Double taxRate = 5.0;

    @Column(name = "line_total", nullable = false)
    @JsonProperty("line_total")
    private Double lineTotal;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getPoId() { return poId; }
    public void setPoId(String poId) { this.poId = poId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }
    public Integer getOrderedQty() { return orderedQty; }
    public void setOrderedQty(Integer orderedQty) { this.orderedQty = orderedQty; }
    public Integer getReceivedQty() { return receivedQty; }
    public void setReceivedQty(Integer receivedQty) { this.receivedQty = receivedQty; }
    public Double getUnitCost() { return unitCost; }
    public void setUnitCost(Double unitCost) { this.unitCost = unitCost; }
    public Double getTaxRate() { return taxRate; }
    public void setTaxRate(Double taxRate) { this.taxRate = taxRate; }
    public Double getLineTotal() { return lineTotal; }
    public void setLineTotal(Double lineTotal) { this.lineTotal = lineTotal; }
}
