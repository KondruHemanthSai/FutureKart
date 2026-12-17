package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "invoices")
public class Invoice {
    @Id @Column(length = 36) private String id;
    @Column(name = "user_id", nullable = false, length = 36) @JsonProperty("user_id") private String userId;
    @Column(name = "invoice_number", nullable = false, length = 60) @JsonProperty("invoice_number") private String invoiceNumber;
    @Column(name = "financial_year", nullable = false, length = 20) @JsonProperty("financial_year") private String financialYear = "2026-27";
    @Column(name = "doc_type", nullable = false, length = 24) @JsonProperty("doc_type") private String docType = "SALES";
    @Column(name = "parent_invoice_id", length = 36) @JsonProperty("parent_invoice_id") private String parentInvoiceId;
    @Column(name = "order_id", length = 36) @JsonProperty("order_id") private String orderId;
    @Column(name = "quotation_id", length = 36) @JsonProperty("quotation_id") private String quotationId;
    @Column(name = "customer_id", length = 36) @JsonProperty("customer_id") private String customerId;
    @Column(name = "customer_name", nullable = false, length = 200) @JsonProperty("customer_name") private String customerName = "Walk-in Customer";
    @Column(name = "customer_gstin", length = 20) @JsonProperty("customer_gstin") private String customerGstin;
    @Column(name = "billing_address", columnDefinition = "TEXT") @JsonProperty("billing_address") private String billingAddress;
    @Column(name = "shipping_address", columnDefinition = "TEXT") @JsonProperty("shipping_address") private String shippingAddress;
    @Column(name = "place_of_supply", length = 100) @JsonProperty("place_of_supply") private String placeOfSupply;
    @Column(name = "supply_type", nullable = false, length = 20) @JsonProperty("supply_type") private String supplyType = "INTRA_STATE";
    @Column(name = "tax_mode", nullable = false, length = 20) @JsonProperty("tax_mode") private String taxMode = "EXCLUSIVE";
    @Column(nullable = false) private Double subtotal = 0.0;
    @Column(name = "item_discount_total", nullable = false) @JsonProperty("item_discount_total") private Double itemDiscountTotal = 0.0;
    @Column(name = "invoice_discount_amount", nullable = false) @JsonProperty("invoice_discount_amount") private Double invoiceDiscountAmount = 0.0;
    @Column(name = "cgst_amount", nullable = false) @JsonProperty("cgst_amount") private Double cgstAmount = 0.0;
    @Column(name = "sgst_amount", nullable = false) @JsonProperty("sgst_amount") private Double sgstAmount = 0.0;
    @Column(name = "igst_amount", nullable = false) @JsonProperty("igst_amount") private Double igstAmount = 0.0;
    @Column(name = "tax_amount", nullable = false) @JsonProperty("tax_amount") private Double taxAmount = 0.0;
    @Column(name = "shipping_charges", nullable = false) @JsonProperty("shipping_charges") private Double shippingCharges = 0.0;
    @Column(name = "additional_charges", nullable = false) @JsonProperty("additional_charges") private Double additionalCharges = 0.0;
    @Column(name = "round_off_amount", nullable = false) @JsonProperty("round_off_amount") private Double roundOffAmount = 0.0;
    @Column(name = "total_amount", nullable = false) @JsonProperty("total_amount") private Double totalAmount = 0.0;
    @Column(name = "paid_amount", nullable = false) @JsonProperty("paid_amount") private Double paidAmount = 0.0;
    @Column(name = "balance_due", nullable = false) @JsonProperty("balance_due") private Double balanceDue = 0.0;
    @Column(nullable = false, length = 24) private String status = "DRAFT";
    @Column(name = "issue_date", nullable = false, length = 40) @JsonProperty("issue_date") private String issueDate;
    @Column(name = "due_date", length = 20) @JsonProperty("due_date") private String dueDate;
    @Column(name = "payment_terms", length = 100) @JsonProperty("payment_terms") private String paymentTerms;
    @Column(name = "terms_and_conditions", columnDefinition = "TEXT") @JsonProperty("terms_and_conditions") private String termsAndConditions;
    @Column(columnDefinition = "TEXT") private String notes;
    @Column(name = "share_token", length = 64, unique = true) @JsonProperty("share_token") private String shareToken;
    @Column(name = "is_locked", nullable = false) @JsonProperty("is_locked") private Boolean locked = false;
    @Column(name = "cancel_reason", columnDefinition = "TEXT") @JsonProperty("cancel_reason") private String cancelReason;
    @Column(name = "cancelled_at", length = 40) @JsonProperty("cancelled_at") private String cancelledAt;
    @Column(name = "template_name", nullable = false, length = 40) @JsonProperty("template_name") private String templateName = "MODERN";
    @Column(name = "upi_qr_payload", columnDefinition = "TEXT") @JsonProperty("upi_qr_payload") private String upiQrPayload;
    @Column(name = "irn_number", length = 100) @JsonProperty("irn_number") private String irnNumber;
    @Column(name = "eway_bill_number", length = 60) @JsonProperty("eway_bill_number") private String ewayBillNumber;
    @Column(name = "created_at", nullable = false, length = 40) @JsonProperty("created_at") private String createdAt;
    @Column(name = "updated_at", nullable = false, length = 40) @JsonProperty("updated_at") private String updatedAt;

    public String getId() { return id; } public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; } public void setUserId(String userId) { this.userId = userId; }
    public String getInvoiceNumber() { return invoiceNumber; } public void setInvoiceNumber(String invoiceNumber) { this.invoiceNumber = invoiceNumber; }
    public String getFinancialYear() { return financialYear; } public void setFinancialYear(String financialYear) { this.financialYear = financialYear; }
    public String getDocType() { return docType; } public void setDocType(String docType) { this.docType = docType; }
    public String getParentInvoiceId() { return parentInvoiceId; } public void setParentInvoiceId(String parentInvoiceId) { this.parentInvoiceId = parentInvoiceId; }
    public String getOrderId() { return orderId; } public void setOrderId(String orderId) { this.orderId = orderId; }
    public String getQuotationId() { return quotationId; } public void setQuotationId(String quotationId) { this.quotationId = quotationId; }
    public String getCustomerId() { return customerId; } public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getCustomerName() { return customerName; } public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getCustomerGstin() { return customerGstin; } public void setCustomerGstin(String customerGstin) { this.customerGstin = customerGstin; }
    public String getBillingAddress() { return billingAddress; } public void setBillingAddress(String billingAddress) { this.billingAddress = billingAddress; }
    public String getShippingAddress() { return shippingAddress; } public void setShippingAddress(String shippingAddress) { this.shippingAddress = shippingAddress; }
    public String getPlaceOfSupply() { return placeOfSupply; } public void setPlaceOfSupply(String placeOfSupply) { this.placeOfSupply = placeOfSupply; }
    public String getSupplyType() { return supplyType; } public void setSupplyType(String supplyType) { this.supplyType = supplyType; }
    public String getTaxMode() { return taxMode; } public void setTaxMode(String taxMode) { this.taxMode = taxMode; }
    public Double getSubtotal() { return subtotal; } public void setSubtotal(Double subtotal) { this.subtotal = subtotal; }
    public Double getItemDiscountTotal() { return itemDiscountTotal; } public void setItemDiscountTotal(Double itemDiscountTotal) { this.itemDiscountTotal = itemDiscountTotal; }
    public Double getInvoiceDiscountAmount() { return invoiceDiscountAmount; } public void setInvoiceDiscountAmount(Double invoiceDiscountAmount) { this.invoiceDiscountAmount = invoiceDiscountAmount; }
    public Double getCgstAmount() { return cgstAmount; } public void setCgstAmount(Double cgstAmount) { this.cgstAmount = cgstAmount; }
    public Double getSgstAmount() { return sgstAmount; } public void setSgstAmount(Double sgstAmount) { this.sgstAmount = sgstAmount; }
    public Double getIgstAmount() { return igstAmount; } public void setIgstAmount(Double igstAmount) { this.igstAmount = igstAmount; }
    public Double getTaxAmount() { return taxAmount; } public void setTaxAmount(Double taxAmount) { this.taxAmount = taxAmount; }
    public Double getShippingCharges() { return shippingCharges; } public void setShippingCharges(Double shippingCharges) { this.shippingCharges = shippingCharges; }
    public Double getAdditionalCharges() { return additionalCharges; } public void setAdditionalCharges(Double additionalCharges) { this.additionalCharges = additionalCharges; }
    public Double getRoundOffAmount() { return roundOffAmount; } public void setRoundOffAmount(Double roundOffAmount) { this.roundOffAmount = roundOffAmount; }
    public Double getTotalAmount() { return totalAmount; } public void setTotalAmount(Double totalAmount) { this.totalAmount = totalAmount; }
    public Double getPaidAmount() { return paidAmount; } public void setPaidAmount(Double paidAmount) { this.paidAmount = paidAmount; }
    public Double getBalanceDue() { return balanceDue; } public void setBalanceDue(Double balanceDue) { this.balanceDue = balanceDue; }
    public String getStatus() { return status; } public void setStatus(String status) { this.status = status; }
    public String getIssueDate() { return issueDate; } public void setIssueDate(String issueDate) { this.issueDate = issueDate; }
    public String getDueDate() { return dueDate; } public void setDueDate(String dueDate) { this.dueDate = dueDate; }
    public String getPaymentTerms() { return paymentTerms; } public void setPaymentTerms(String paymentTerms) { this.paymentTerms = paymentTerms; }
    public String getTermsAndConditions() { return termsAndConditions; } public void setTermsAndConditions(String termsAndConditions) { this.termsAndConditions = termsAndConditions; }
    public String getNotes() { return notes; } public void setNotes(String notes) { this.notes = notes; }
    public String getShareToken() { return shareToken; } public void setShareToken(String shareToken) { this.shareToken = shareToken; }
    public boolean isLocked() { return Boolean.TRUE.equals(locked); } public void setLocked(Boolean locked) { this.locked = locked; }
    public String getCancelReason() { return cancelReason; } public void setCancelReason(String cancelReason) { this.cancelReason = cancelReason; }
    public String getCancelledAt() { return cancelledAt; } public void setCancelledAt(String cancelledAt) { this.cancelledAt = cancelledAt; }
    public String getTemplateName() { return templateName; } public void setTemplateName(String templateName) { this.templateName = templateName; }
    public String getUpiQrPayload() { return upiQrPayload; } public void setUpiQrPayload(String upiQrPayload) { this.upiQrPayload = upiQrPayload; }
    public String getIrnNumber() { return irnNumber; } public void setIrnNumber(String irnNumber) { this.irnNumber = irnNumber; }
    public String getEwayBillNumber() { return ewayBillNumber; } public void setEwayBillNumber(String ewayBillNumber) { this.ewayBillNumber = ewayBillNumber; }
    public String getCreatedAt() { return createdAt; } public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getUpdatedAt() { return updatedAt; } public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
}
