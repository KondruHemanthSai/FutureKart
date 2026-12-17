package com.futurekart.inventory.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "customers")
public class Customer {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "user_id", nullable = false, length = 36)
    @JsonProperty("user_id")
    private String userId;

    @Column(name = "customer_type", nullable = false, length = 20)
    @JsonProperty("customer_type")
    private String customerType = "individual";

    @Column(nullable = false, length = 200)
    private String name;

    @Column(name = "company_name", length = 200)
    @JsonProperty("company_name")
    private String companyName;

    @Column(length = 255)
    private String email;

    @Column(length = 40)
    private String phone;

    @Column(name = "alternate_phone", length = 40)
    @JsonProperty("alternate_phone")
    private String alternatePhone;

    @Column(length = 20)
    private String gstin;

    @Column(length = 20)
    private String pan;

    @Column(name = "tax_treatment", nullable = false, length = 40)
    @JsonProperty("tax_treatment")
    private String taxTreatment = "unregistered";

    @Column(name = "state_code", length = 40)
    @JsonProperty("state_code")
    private String stateCode;

    @Column(name = "billing_address", columnDefinition = "TEXT")
    @JsonProperty("billing_address")
    private String billingAddress;

    @Column(name = "shipping_address", columnDefinition = "TEXT")
    @JsonProperty("shipping_address")
    private String shippingAddress;

    @Column(name = "credit_limit", nullable = false)
    @JsonProperty("credit_limit")
    private Double creditLimit = 0.0;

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
    public String getCustomerType() { return customerType; }
    public void setCustomerType(String customerType) { this.customerType = customerType; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCompanyName() { return companyName; }
    public void setCompanyName(String companyName) { this.companyName = companyName; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getAlternatePhone() { return alternatePhone; }
    public void setAlternatePhone(String alternatePhone) { this.alternatePhone = alternatePhone; }
    public String getGstin() { return gstin; }
    public void setGstin(String gstin) { this.gstin = gstin; }
    public String getPan() { return pan; }
    public void setPan(String pan) { this.pan = pan; }
    public String getTaxTreatment() { return taxTreatment; }
    public void setTaxTreatment(String taxTreatment) { this.taxTreatment = taxTreatment; }
    public String getStateCode() { return stateCode; }
    public void setStateCode(String stateCode) { this.stateCode = stateCode; }
    public String getBillingAddress() { return billingAddress; }
    public void setBillingAddress(String billingAddress) { this.billingAddress = billingAddress; }
    public String getShippingAddress() { return shippingAddress; }
    public void setShippingAddress(String shippingAddress) { this.shippingAddress = shippingAddress; }
    public Double getCreditLimit() { return creditLimit; }
    public void setCreditLimit(Double creditLimit) { this.creditLimit = creditLimit; }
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
