package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "invoice_sequences")
public class InvoiceSequence {
    @Id @Column(length = 36) private String id;
    @Column(name = "user_id", nullable = false, length = 36) @JsonProperty("user_id") private String userId;
    @Column(name = "financial_year", nullable = false, length = 20) @JsonProperty("financial_year") private String financialYear;
    @Column(name = "doc_type", nullable = false, length = 24) @JsonProperty("doc_type") private String docType;
    @Column(name = "next_number", nullable = false) @JsonProperty("next_number") private Integer nextNumber = 1;

    public String getId() { return id; } public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; } public void setUserId(String userId) { this.userId = userId; }
    public String getFinancialYear() { return financialYear; } public void setFinancialYear(String financialYear) { this.financialYear = financialYear; }
    public String getDocType() { return docType; } public void setDocType(String docType) { this.docType = docType; }
    public Integer getNextNumber() { return nextNumber; } public void setNextNumber(Integer nextNumber) { this.nextNumber = nextNumber; }
}
