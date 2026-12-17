package com.futurekart.inventory.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "purchase_invoices")
public class PurchaseInvoice {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "user_id", nullable = false, length = 36)
    @JsonProperty("user_id")
    private String userId;

    @Column(name = "invoice_number", nullable = false, length = 50)
    @JsonProperty("invoice_number")
    private String invoiceNumber;

    @Column(name = "po_id", length = 36)
    @JsonProperty("po_id")
    private String poId;

    @Column(name = "grn_id", length = 36)
    @JsonProperty("grn_id")
    private String grnId;

    @Column(name = "supplier_id", nullable = false, length = 36)
    @JsonProperty("supplier_id")
    private String supplierId;

    @Column(name = "supplier_name", nullable = false, length = 200)
    @JsonProperty("supplier_name")
    private String supplierName;

    @Column(nullable = false)
    private Double subtotal = 0.0;

    @Column(name = "tax_amount", nullable = false)
    @JsonProperty("tax_amount")
    private Double taxAmount = 0.0;

    @Column(name = "total_amount", nullable = false)
    @JsonProperty("total_amount")
    private Double totalAmount = 0.0;

    @Column(name = "paid_amount", nullable = false)
    @JsonProperty("paid_amount")
    private Double paidAmount = 0.0;

    @Column(nullable = false, length = 24)
    private String status = "UNPAID"; // UNPAID | PARTIAL | PAID

    @Column(name = "invoice_date", nullable = false, length = 40)
    @JsonProperty("invoice_date")
    private String invoiceDate;

    @Column(name = "due_date", length = 20)
    @JsonProperty("due_date")
    private String dueDate;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_at", nullable = false, length = 40)
    @JsonProperty("created_at")
    private String createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getInvoiceNumber() { return invoiceNumber; }
    public void setInvoiceNumber(String invoiceNumber) { this.invoiceNumber = invoiceNumber; }
    public String getPoId() { return poId; }
    public void setPoId(String poId) { this.poId = poId; }
    public String getGrnId() { return grnId; }
    public void setGrnId(String grnId) { this.grnId = grnId; }
    public String getSupplierId() { return supplierId; }
    public void setSupplierId(String supplierId) { this.supplierId = supplierId; }
    public String getSupplierName() { return supplierName; }
    public void setSupplierName(String supplierName) { this.supplierName = supplierName; }
    public Double getSubtotal() { return subtotal; }
    public void setSubtotal(Double subtotal) { this.subtotal = subtotal; }
    public Double getTaxAmount() { return taxAmount; }
    public void setTaxAmount(Double taxAmount) { this.taxAmount = taxAmount; }
    public Double getTotalAmount() { return totalAmount; }
    public void setTotalAmount(Double totalAmount) { this.totalAmount = totalAmount; }
    public Double getPaidAmount() { return paidAmount; }
    public void setPaidAmount(Double paidAmount) { this.paidAmount = paidAmount; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getInvoiceDate() { return invoiceDate; }
    public void setInvoiceDate(String invoiceDate) { this.invoiceDate = invoiceDate; }
    public String getDueDate() { return dueDate; }
    public void setDueDate(String dueDate) { this.dueDate = dueDate; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
