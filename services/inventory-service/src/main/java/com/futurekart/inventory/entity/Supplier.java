package com.futurekart.inventory.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "suppliers")
public class Supplier {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "user_id", nullable = false, length = 36)
    @JsonProperty("user_id")
    private String userId;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(name = "contact_person", length = 150)
    @JsonProperty("contact_person")
    private String contactPerson;

    @Column(length = 255)
    private String email;

    @Column(length = 40)
    private String phone;

    @Column(length = 20)
    private String gstin;

    @Column(length = 20)
    private String pan;

    @Column(name = "payment_terms", nullable = false, length = 100)
    @JsonProperty("payment_terms")
    private String paymentTerms = "Net 30";

    @Column(columnDefinition = "TEXT")
    private String address;

    @Column(name = "opening_balance", nullable = false)
    @JsonProperty("opening_balance")
    private Double openingBalance = 0.0;

    @Column(name = "outstanding_balance", nullable = false)
    @JsonProperty("outstanding_balance")
    private Double outstandingBalance = 0.0;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "is_archived", nullable = false)
    @JsonProperty("is_archived")
    private Boolean archived = false;

    @Column(name = "created_at", nullable = false, length = 40)
    @JsonProperty("created_at")
    private String createdAt;

    @Column(name = "updated_at", nullable = false, length = 40)
    @JsonProperty("updated_at")
    private String updatedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getContactPerson() { return contactPerson; }
    public void setContactPerson(String contactPerson) { this.contactPerson = contactPerson; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getGstin() { return gstin; }
    public void setGstin(String gstin) { this.gstin = gstin; }
    public String getPan() { return pan; }
    public void setPan(String pan) { this.pan = pan; }
    public String getPaymentTerms() { return paymentTerms; }
    public void setPaymentTerms(String paymentTerms) { this.paymentTerms = paymentTerms; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public Double getOpeningBalance() { return openingBalance; }
    public void setOpeningBalance(Double openingBalance) { this.openingBalance = openingBalance; }
    public Double getOutstandingBalance() { return outstandingBalance; }
    public void setOutstandingBalance(Double outstandingBalance) { this.outstandingBalance = outstandingBalance; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public boolean isArchived() { return Boolean.TRUE.equals(archived); }
    public void setArchived(Boolean archived) { this.archived = archived; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
}
