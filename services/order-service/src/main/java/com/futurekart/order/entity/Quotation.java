package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "quotations")
public class Quotation {
    @Id @Column(length = 36) private String id;
    @Column(name = "user_id", nullable = false, length = 36) @JsonProperty("user_id") private String userId;
    @Column(name = "quote_number", nullable = false, length = 40) @JsonProperty("quote_number") private String quoteNumber;
    @Column(name = "customer_id", length = 36) @JsonProperty("customer_id") private String customerId;
    @Column(name = "customer_name", nullable = false, length = 200) @JsonProperty("customer_name") private String customerName = "Walk-in Customer";
    @Column(name = "valid_until", length = 20) @JsonProperty("valid_until") private String validUntil;
    @Column(nullable = false, length = 24) private String status = "DRAFT";
    @Column(nullable = false) private Double subtotal = 0.0;
    @Column(name = "discount_amount", nullable = false) @JsonProperty("discount_amount") private Double discountAmount = 0.0;
    @Column(name = "tax_amount", nullable = false) @JsonProperty("tax_amount") private Double taxAmount = 0.0;
    @Column(name = "total_amount", nullable = false) @JsonProperty("total_amount") private Double totalAmount = 0.0;
    @Column(columnDefinition = "TEXT") private String notes;
    @Column(name = "terms_and_conditions", columnDefinition = "TEXT") @JsonProperty("terms_and_conditions") private String termsAndConditions;
    @Column(name = "share_token", length = 64, unique = true) @JsonProperty("share_token") private String shareToken;
    @Column(name = "converted_order_id", length = 36) @JsonProperty("converted_order_id") private String convertedOrderId;
    @Column(name = "converted_invoice_id", length = 36) @JsonProperty("converted_invoice_id") private String convertedInvoiceId;
    @Column(name = "created_at", nullable = false, length = 40) @JsonProperty("created_at") private String createdAt;
    @Column(name = "updated_at", nullable = false, length = 40) @JsonProperty("updated_at") private String updatedAt;

    public String getId() { return id; } public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; } public void setUserId(String userId) { this.userId = userId; }
    public String getQuoteNumber() { return quoteNumber; } public void setQuoteNumber(String quoteNumber) { this.quoteNumber = quoteNumber; }
    public String getCustomerId() { return customerId; } public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getCustomerName() { return customerName; } public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getValidUntil() { return validUntil; } public void setValidUntil(String validUntil) { this.validUntil = validUntil; }
    public String getStatus() { return status; } public void setStatus(String status) { this.status = status; }
    public Double getSubtotal() { return subtotal; } public void setSubtotal(Double subtotal) { this.subtotal = subtotal; }
    public Double getDiscountAmount() { return discountAmount; } public void setDiscountAmount(Double discountAmount) { this.discountAmount = discountAmount; }
    public Double getTaxAmount() { return taxAmount; } public void setTaxAmount(Double taxAmount) { this.taxAmount = taxAmount; }
    public Double getTotalAmount() { return totalAmount; } public void setTotalAmount(Double totalAmount) { this.totalAmount = totalAmount; }
    public String getNotes() { return notes; } public void setNotes(String notes) { this.notes = notes; }
    public String getTermsAndConditions() { return termsAndConditions; } public void setTermsAndConditions(String termsAndConditions) { this.termsAndConditions = termsAndConditions; }
    public String getShareToken() { return shareToken; } public void setShareToken(String shareToken) { this.shareToken = shareToken; }
    public String getConvertedOrderId() { return convertedOrderId; } public void setConvertedOrderId(String convertedOrderId) { this.convertedOrderId = convertedOrderId; }
    public String getConvertedInvoiceId() { return convertedInvoiceId; } public void setConvertedInvoiceId(String convertedInvoiceId) { this.convertedInvoiceId = convertedInvoiceId; }
    public String getCreatedAt() { return createdAt; } public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getUpdatedAt() { return updatedAt; } public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
}
