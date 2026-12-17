package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "invoice_audit_logs")
public class InvoiceAuditLog {
    @Id @Column(length = 36) private String id;
    @Column(name = "user_id", nullable = false, length = 36) @JsonProperty("user_id") private String userId;
    @Column(name = "invoice_id", nullable = false, length = 36) @JsonProperty("invoice_id") private String invoiceId;
    @Column(nullable = false, length = 40) private String action;
    @Column(columnDefinition = "TEXT") private String details;
    @Column(name = "created_at", nullable = false, length = 40) @JsonProperty("created_at") private String createdAt;

    public String getId() { return id; } public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; } public void setUserId(String userId) { this.userId = userId; }
    public String getInvoiceId() { return invoiceId; } public void setInvoiceId(String invoiceId) { this.invoiceId = invoiceId; }
    public String getAction() { return action; } public void setAction(String action) { this.action = action; }
    public String getDetails() { return details; } public void setDetails(String details) { this.details = details; }
    public String getCreatedAt() { return createdAt; } public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
