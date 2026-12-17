package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "invoice_items")
public class InvoiceItem {
    @Id @Column(length = 36) private String id;
    @Column(name = "invoice_id", nullable = false, length = 36) @JsonProperty("invoice_id") private String invoiceId;
    @Column(name = "product_id", length = 36) @JsonProperty("product_id") private String productId;
    @Column(name = "product_name", nullable = false, length = 200) @JsonProperty("product_name") private String productName;
    @Column(name = "hsn_sac_code", length = 30) @JsonProperty("hsn_sac_code") private String hsnSacCode;
    @Column(nullable = false) private Integer quantity;
    @Column(name = "unit_price", nullable = false) @JsonProperty("unit_price") private Double unitPrice;
    @Column(name = "discount_type", nullable = false, length = 16) @JsonProperty("discount_type") private String discountType = "FLAT";
    @Column(name = "discount_value", nullable = false) @JsonProperty("discount_value") private Double discountValue = 0.0;
    @Column(name = "discount_amount", nullable = false) @JsonProperty("discount_amount") private Double discountAmount = 0.0;
    @Column(name = "tax_rate", nullable = false) @JsonProperty("tax_rate") private Double taxRate = 5.0;
    @Column(name = "tax_exempt", nullable = false) @JsonProperty("tax_exempt") private Boolean taxExempt = false;
    @Column(name = "taxable_amount", nullable = false) @JsonProperty("taxable_amount") private Double taxableAmount = 0.0;
    @Column(name = "cgst_amount", nullable = false) @JsonProperty("cgst_amount") private Double cgstAmount = 0.0;
    @Column(name = "sgst_amount", nullable = false) @JsonProperty("sgst_amount") private Double sgstAmount = 0.0;
    @Column(name = "igst_amount", nullable = false) @JsonProperty("igst_amount") private Double igstAmount = 0.0;
    @Column(name = "line_total", nullable = false) @JsonProperty("line_total") private Double lineTotal = 0.0;

    public String getId() { return id; } public void setId(String id) { this.id = id; }
    public String getInvoiceId() { return invoiceId; } public void setInvoiceId(String invoiceId) { this.invoiceId = invoiceId; }
    public String getProductId() { return productId; } public void setProductId(String productId) { this.productId = productId; }
    public String getProductName() { return productName; } public void setProductName(String productName) { this.productName = productName; }
    public String getHsnSacCode() { return hsnSacCode; } public void setHsnSacCode(String hsnSacCode) { this.hsnSacCode = hsnSacCode; }
    public Integer getQuantity() { return quantity; } public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public Double getUnitPrice() { return unitPrice; } public void setUnitPrice(Double unitPrice) { this.unitPrice = unitPrice; }
    public String getDiscountType() { return discountType; } public void setDiscountType(String discountType) { this.discountType = discountType; }
    public Double getDiscountValue() { return discountValue; } public void setDiscountValue(Double discountValue) { this.discountValue = discountValue; }
    public Double getDiscountAmount() { return discountAmount; } public void setDiscountAmount(Double discountAmount) { this.discountAmount = discountAmount; }
    public Double getTaxRate() { return taxRate; } public void setTaxRate(Double taxRate) { this.taxRate = taxRate; }
    public boolean isTaxExempt() { return Boolean.TRUE.equals(taxExempt); } public void setTaxExempt(Boolean taxExempt) { this.taxExempt = taxExempt; }
    public Double getTaxableAmount() { return taxableAmount; } public void setTaxableAmount(Double taxableAmount) { this.taxableAmount = taxableAmount; }
    public Double getCgstAmount() { return cgstAmount; } public void setCgstAmount(Double cgstAmount) { this.cgstAmount = cgstAmount; }
    public Double getSgstAmount() { return sgstAmount; } public void setSgstAmount(Double sgstAmount) { this.sgstAmount = sgstAmount; }
    public Double getIgstAmount() { return igstAmount; } public void setIgstAmount(Double igstAmount) { this.igstAmount = igstAmount; }
    public Double getLineTotal() { return lineTotal; } public void setLineTotal(Double lineTotal) { this.lineTotal = lineTotal; }
}
