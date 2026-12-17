package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "order_items")
public class OrderItem {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "order_id", nullable = false, length = 36)
    @JsonProperty("order_id")
    private String orderId;

    @Column(name = "product_id", length = 36)
    @JsonProperty("product_id")
    private String productId;

    @Column(name = "product_name", nullable = false, length = 200)
    @JsonProperty("product_name")
    private String productName;

    @Column(nullable = false)
    private Integer quantity;

    @Column(name = "fulfilled_qty", nullable = false)
    @JsonProperty("fulfilled_qty")
    private Integer fulfilledQty = 0;

    @Column(name = "discount_amount", nullable = false)
    @JsonProperty("discount_amount")
    private Double discountAmount = 0.0;

    @Column(name = "tax_rate", nullable = false)
    @JsonProperty("tax_rate")
    private Double taxRate = 5.0;

    @Column(name = "tax_amount", nullable = false)
    @JsonProperty("tax_amount")
    private Double taxAmount = 0.0;

    @Column(name = "unit_price", nullable = false)
    @JsonProperty("unit_price")
    private Double unitPrice;

    @Column(name = "total_price", nullable = false)
    @JsonProperty("total_price")
    private Double totalPrice;

    @Column(name = "created_at", length = 40)
    @JsonProperty("created_at")
    private String createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public Integer getFulfilledQty() { return fulfilledQty; }
    public void setFulfilledQty(Integer fulfilledQty) { this.fulfilledQty = fulfilledQty; }
    public Double getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(Double discountAmount) { this.discountAmount = discountAmount; }
    public Double getTaxRate() { return taxRate; }
    public void setTaxRate(Double taxRate) { this.taxRate = taxRate; }
    public Double getTaxAmount() { return taxAmount; }
    public void setTaxAmount(Double taxAmount) { this.taxAmount = taxAmount; }
    public Double getUnitPrice() { return unitPrice; }
    public void setUnitPrice(Double unitPrice) { this.unitPrice = unitPrice; }
    public Double getTotalPrice() { return totalPrice; }
    public void setTotalPrice(Double totalPrice) { this.totalPrice = totalPrice; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
