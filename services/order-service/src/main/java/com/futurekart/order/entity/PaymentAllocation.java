package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "payment_allocations")
public class PaymentAllocation {
    @Id @Column(length = 36) private String id;
    @Column(name = "user_id", nullable = false, length = 36) @JsonProperty("user_id") private String userId;
    @Column(name = "payment_id", nullable = false, length = 36) @JsonProperty("payment_id") private String paymentId;
    @Column(name = "invoice_id", nullable = false, length = 36) @JsonProperty("invoice_id") private String invoiceId;
    @Column(name = "invoice_number", nullable = false, length = 60) @JsonProperty("invoice_number") private String invoiceNumber;
    @Column(nullable = false) private Double amount;
    @Column(name = "created_at", nullable = false, length = 40) @JsonProperty("created_at") private String createdAt;

    public String getId() { return id; } public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; } public void setUserId(String userId) { this.userId = userId; }
    public String getPaymentId() { return paymentId; } public void setPaymentId(String paymentId) { this.paymentId = paymentId; }
    public String getInvoiceId() { return invoiceId; } public void setInvoiceId(String invoiceId) { this.invoiceId = invoiceId; }
    public String getInvoiceNumber() { return invoiceNumber; } public void setInvoiceNumber(String invoiceNumber) { this.invoiceNumber = invoiceNumber; }
    public Double getAmount() { return amount; } public void setAmount(Double amount) { this.amount = amount; }
    public String getCreatedAt() { return createdAt; } public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
