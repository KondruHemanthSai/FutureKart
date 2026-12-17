package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "orders")
public class Order {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "order_number", nullable = false)
    @JsonProperty("order_number")
    private Integer orderNumber;

    @Column(name = "table_number", length = 50)
    @JsonProperty("table_number")
    private String tableNumber;

    @Column(nullable = false)
    private Double subtotal;

    @Column(nullable = false)
    private Double tax;

    @Column(nullable = false)
    private Double total;

    @Column(nullable = false, length = 32)
    private String status = "completed";

    @Column(name = "user_id", nullable = false, length = 36)
    @JsonProperty("user_id")
    private String userId;

    @Column(name = "customer_id", length = 36)
    @JsonProperty("customer_id")
    private String customerId;

    @Column(name = "customer_name", length = 200)
    @JsonProperty("customer_name")
    private String customerName;

    @Column(name = "shipping_address", columnDefinition = "TEXT")
    @JsonProperty("shipping_address")
    private String shippingAddress;

    @Column(name = "discount_amount", nullable = false)
    @JsonProperty("discount_amount")
    private Double discountAmount = 0.0;

    @Column(name = "tax_mode", nullable = false, length = 20)
    @JsonProperty("tax_mode")
    private String taxMode = "EXCLUSIVE";

    @Column(name = "order_source", nullable = false, length = 20)
    @JsonProperty("order_source")
    private String orderSource = "POS";

    @Column(name = "quotation_id", length = 36)
    @JsonProperty("quotation_id")
    private String quotationId;

    @Column(name = "invoice_id", length = 36)
    @JsonProperty("invoice_id")
    private String invoiceId;

    @Column(name = "shipment_status", length = 30)
    @JsonProperty("shipment_status")
    private String shipmentStatus;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "status_history_json", columnDefinition = "TEXT")
    @JsonProperty("status_history_json")
    private String statusHistoryJson;

    @Column(name = "created_at", length = 40)
    @JsonProperty("created_at")
    private String createdAt;

    @Column(name = "completed_at", length = 40)
    @JsonProperty("completed_at")
    private String completedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public Integer getOrderNumber() { return orderNumber; }
    public void setOrderNumber(Integer orderNumber) { this.orderNumber = orderNumber; }
    public String getTableNumber() { return tableNumber; }
    public void setTableNumber(String tableNumber) { this.tableNumber = tableNumber; }
    public Double getSubtotal() { return subtotal; }
    public void setSubtotal(Double subtotal) { this.subtotal = subtotal; }
    public Double getTax() { return tax; }
    public void setTax(Double tax) { this.tax = tax; }
    public Double getTotal() { return total; }
    public void setTotal(Double total) { this.total = total; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getShippingAddress() { return shippingAddress; }
    public void setShippingAddress(String shippingAddress) { this.shippingAddress = shippingAddress; }
    public Double getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(Double discountAmount) { this.discountAmount = discountAmount; }
    public String getTaxMode() { return taxMode; }
    public void setTaxMode(String taxMode) { this.taxMode = taxMode; }
    public String getOrderSource() { return orderSource; }
    public void setOrderSource(String orderSource) { this.orderSource = orderSource; }
    public String getQuotationId() { return quotationId; }
    public void setQuotationId(String quotationId) { this.quotationId = quotationId; }
    public String getInvoiceId() { return invoiceId; }
    public void setInvoiceId(String invoiceId) { this.invoiceId = invoiceId; }
    public String getShipmentStatus() { return shipmentStatus; }
    public void setShipmentStatus(String shipmentStatus) { this.shipmentStatus = shipmentStatus; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getStatusHistoryJson() { return statusHistoryJson; }
    public void setStatusHistoryJson(String statusHistoryJson) { this.statusHistoryJson = statusHistoryJson; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getCompletedAt() { return completedAt; }
    public void setCompletedAt(String completedAt) { this.completedAt = completedAt; }
}
