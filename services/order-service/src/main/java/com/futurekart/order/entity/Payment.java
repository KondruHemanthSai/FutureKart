package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "payments")
public class Payment {
    @Id @Column(length = 36) private String id;
    @Column(name = "user_id", nullable = false, length = 36) @JsonProperty("user_id") private String userId;
    @Column(name = "receipt_number", nullable = false, length = 50) @JsonProperty("receipt_number") private String receiptNumber;
    @Column(name = "payment_type", nullable = false, length = 20) @JsonProperty("payment_type") private String paymentType = "RECEIPT";
    @Column(name = "customer_id", length = 36) @JsonProperty("customer_id") private String customerId;
    @Column(name = "customer_name", nullable = false, length = 200) @JsonProperty("customer_name") private String customerName = "Walk-in Customer";
    @Column(name = "payment_mode", nullable = false, length = 30) @JsonProperty("payment_mode") private String paymentMode;
    @Column(nullable = false) private Double amount;
    @Column(name = "allocated_amount", nullable = false) @JsonProperty("allocated_amount") private Double allocatedAmount = 0.0;
    @Column(name = "unallocated_amount", nullable = false) @JsonProperty("unallocated_amount") private Double unallocatedAmount = 0.0;
    @Column(name = "reference_no", length = 100) @JsonProperty("reference_no") private String referenceNo;
    @Column(name = "payment_date", nullable = false, length = 40) @JsonProperty("payment_date") private String paymentDate;
    @Column(columnDefinition = "TEXT") private String notes;
    @Column(nullable = false, length = 24) private String status = "COMPLETED";
    @Column(name = "created_at", nullable = false, length = 40) @JsonProperty("created_at") private String createdAt;

    public String getId() { return id; } public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; } public void setUserId(String userId) { this.userId = userId; }
    public String getReceiptNumber() { return receiptNumber; } public void setReceiptNumber(String receiptNumber) { this.receiptNumber = receiptNumber; }
    public String getPaymentType() { return paymentType; } public void setPaymentType(String paymentType) { this.paymentType = paymentType; }
    public String getCustomerId() { return customerId; } public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getCustomerName() { return customerName; } public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getPaymentMode() { return paymentMode; } public void setPaymentMode(String paymentMode) { this.paymentMode = paymentMode; }
    public Double getAmount() { return amount; } public void setAmount(Double amount) { this.amount = amount; }
    public Double getAllocatedAmount() { return allocatedAmount; } public void setAllocatedAmount(Double allocatedAmount) { this.allocatedAmount = allocatedAmount; }
    public Double getUnallocatedAmount() { return unallocatedAmount; } public void setUnallocatedAmount(Double unallocatedAmount) { this.unallocatedAmount = unallocatedAmount; }
    public String getReferenceNo() { return referenceNo; } public void setReferenceNo(String referenceNo) { this.referenceNo = referenceNo; }
    public String getPaymentDate() { return paymentDate; } public void setPaymentDate(String paymentDate) { this.paymentDate = paymentDate; }
    public String getNotes() { return notes; } public void setNotes(String notes) { this.notes = notes; }
    public String getStatus() { return status; } public void setStatus(String status) { this.status = status; }
    public String getCreatedAt() { return createdAt; } public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
