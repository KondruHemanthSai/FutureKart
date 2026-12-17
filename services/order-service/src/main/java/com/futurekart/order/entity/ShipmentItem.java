package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "shipment_items")
public class ShipmentItem {
    @Id @Column(length = 36) private String id;
    @Column(name = "shipment_id", nullable = false, length = 36) @JsonProperty("shipment_id") private String shipmentId;
    @Column(name = "order_item_id", length = 36) @JsonProperty("order_item_id") private String orderItemId;
    @Column(name = "product_id", length = 36) @JsonProperty("product_id") private String productId;
    @Column(name = "product_name", nullable = false, length = 200) @JsonProperty("product_name") private String productName;
    @Column(nullable = false) private Integer quantity;

    public String getId() { return id; } public void setId(String id) { this.id = id; }
    public String getShipmentId() { return shipmentId; } public void setShipmentId(String shipmentId) { this.shipmentId = shipmentId; }
    public String getOrderItemId() { return orderItemId; } public void setOrderItemId(String orderItemId) { this.orderItemId = orderItemId; }
    public String getProductId() { return productId; } public void setProductId(String productId) { this.productId = productId; }
    public String getProductName() { return productName; } public void setProductName(String productName) { this.productName = productName; }
    public Integer getQuantity() { return quantity; } public void setQuantity(Integer quantity) { this.quantity = quantity; }
}
