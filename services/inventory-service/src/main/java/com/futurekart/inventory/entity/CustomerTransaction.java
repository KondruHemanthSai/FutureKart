package com.futurekart.inventory.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "customer_transactions")
public class CustomerTransaction {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "user_id", nullable = false, length = 36)
    @JsonProperty("user_id")
    private String userId;

    @Column(name = "customer_id", nullable = false, length = 36)
    @JsonProperty("customer_id")
    private String customerId;

    @Column(name = "tx_type", nullable = false, length = 32)
    @JsonProperty("tx_type")
    private String txType; // OPENING | INVOICE | ORDER | PAYMENT | REFUND | ADJUSTMENT

    @Column(name = "reference_no", length = 80)
    @JsonProperty("reference_no")
    private String referenceNo;

    @Column(name = "order_id", length = 36)
    @JsonProperty("order_id")
    private String orderId;

    @Column(name = "debit_amount", nullable = false)
    @JsonProperty("debit_amount")
    private Double debitAmount = 0.0;

    @Column(name = "credit_amount", nullable = false)
    @JsonProperty("credit_amount")
    private Double creditAmount = 0.0;

    @Column(name = "payment_mode", length = 40)
    @JsonProperty("payment_mode")
    private String paymentMode;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "tx_date", nullable = false, length = 40)
    @JsonProperty("tx_date")
    private String txDate;

    @Column(name = "created_at", nullable = false, length = 40)
    @JsonProperty("created_at")
    private String createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getTxType() { return txType; }
    public void setTxType(String txType) { this.txType = txType; }
    public String getReferenceNo() { return referenceNo; }
    public void setReferenceNo(String referenceNo) { this.referenceNo = referenceNo; }
    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }
    public Double getDebitAmount() { return debitAmount; }
    public void setDebitAmount(Double debitAmount) { this.debitAmount = debitAmount; }
    public Double getCreditAmount() { return creditAmount; }
    public void setCreditAmount(Double creditAmount) { this.creditAmount = creditAmount; }
    public String getPaymentMode() { return paymentMode; }
    public void setPaymentMode(String paymentMode) { this.paymentMode = paymentMode; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getTxDate() { return txDate; }
    public void setTxDate(String txDate) { this.txDate = txDate; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
