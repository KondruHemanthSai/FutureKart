package com.futurekart.auth.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "businesses")
public class BusinessProfile {
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "tenant_id", nullable = false, unique = true, length = 36)
    @JsonProperty("tenant_id")
    private String tenantId;

    @Column(name = "company_name", nullable = false, length = 200)
    @JsonProperty("company_name")
    private String companyName;

    @Column(name = "legal_name", length = 200)
    @JsonProperty("legal_name")
    private String legalName;

    @Column(length = 255)
    private String tagline;

    @Column(name = "logo_url", columnDefinition = "MEDIUMTEXT")
    @JsonProperty("logo_url")
    private String logoUrl;

    @Column(name = "brand_color", nullable = false, length = 20)
    @JsonProperty("brand_color")
    private String brandColor = "#6366f1";

    @Column(length = 255)
    private String email;

    @Column(length = 40)
    private String phone;

    @Column(length = 255)
    private String website;

    @Column(name = "address_line1", length = 255)
    @JsonProperty("address_line1")
    private String addressLine1;

    @Column(name = "address_line2", length = 255)
    @JsonProperty("address_line2")
    private String addressLine2;

    @Column(length = 100)
    private String city;

    @Column(length = 100)
    private String state;

    @Column(name = "postal_code", length = 20)
    @JsonProperty("postal_code")
    private String postalCode;

    @Column(nullable = false, length = 100)
    private String country = "India";

    @Column(length = 20)
    private String gstin;

    @Column(length = 20)
    private String pan;

    @Column(name = "bank_account_name", length = 150)
    @JsonProperty("bank_account_name")
    private String bankAccountName;

    @Column(name = "bank_name", length = 150)
    @JsonProperty("bank_name")
    private String bankName;

    @Column(name = "bank_account_number", length = 60)
    @JsonProperty("bank_account_number")
    private String bankAccountNumber;

    @Column(name = "bank_ifsc", length = 30)
    @JsonProperty("bank_ifsc")
    private String bankIfsc;

    @Column(name = "upi_id", length = 120)
    @JsonProperty("upi_id")
    private String upiId;

    @Column(name = "financial_year", nullable = false, length = 20)
    @JsonProperty("financial_year")
    private String financialYear = "2026-27";

    @Column(name = "fy_start_month", nullable = false)
    @JsonProperty("fy_start_month")
    private Integer fyStartMonth = 4;

    @Column(name = "currency_code", nullable = false, length = 10)
    @JsonProperty("currency_code")
    private String currencyCode = "INR";

    @Column(name = "currency_symbol", nullable = false, length = 10)
    @JsonProperty("currency_symbol")
    private String currencySymbol = "₹";

    @Column(nullable = false, length = 64)
    private String timezone = "Asia/Kolkata";

    @Column(name = "invoice_prefix", nullable = false, length = 20)
    @JsonProperty("invoice_prefix")
    private String invoicePrefix = "FK";

    @Column(name = "created_at", nullable = false, length = 40)
    @JsonProperty("created_at")
    private String createdAt;

    @Column(name = "updated_at", nullable = false, length = 40)
    @JsonProperty("updated_at")
    private String updatedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getCompanyName() { return companyName; }
    public void setCompanyName(String companyName) { this.companyName = companyName; }
    public String getLegalName() { return legalName; }
    public void setLegalName(String legalName) { this.legalName = legalName; }
    public String getTagline() { return tagline; }
    public void setTagline(String tagline) { this.tagline = tagline; }
    public String getLogoUrl() { return logoUrl; }
    public void setLogoUrl(String logoUrl) { this.logoUrl = logoUrl; }
    public String getBrandColor() { return brandColor; }
    public void setBrandColor(String brandColor) { this.brandColor = brandColor; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getWebsite() { return website; }
    public void setWebsite(String website) { this.website = website; }
    public String getAddressLine1() { return addressLine1; }
    public void setAddressLine1(String addressLine1) { this.addressLine1 = addressLine1; }
    public String getAddressLine2() { return addressLine2; }
    public void setAddressLine2(String addressLine2) { this.addressLine2 = addressLine2; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getState() { return state; }
    public void setState(String state) { this.state = state; }
    public String getPostalCode() { return postalCode; }
    public void setPostalCode(String postalCode) { this.postalCode = postalCode; }
    public String getCountry() { return country; }
    public void setCountry(String country) { this.country = country; }
    public String getGstin() { return gstin; }
    public void setGstin(String gstin) { this.gstin = gstin; }
    public String getPan() { return pan; }
    public void setPan(String pan) { this.pan = pan; }
    public String getBankAccountName() { return bankAccountName; }
    public void setBankAccountName(String bankAccountName) { this.bankAccountName = bankAccountName; }
    public String getBankName() { return bankName; }
    public void setBankName(String bankName) { this.bankName = bankName; }
    public String getBankAccountNumber() { return bankAccountNumber; }
    public void setBankAccountNumber(String bankAccountNumber) { this.bankAccountNumber = bankAccountNumber; }
    public String getBankIfsc() { return bankIfsc; }
    public void setBankIfsc(String bankIfsc) { this.bankIfsc = bankIfsc; }
    public String getUpiId() { return upiId; }
    public void setUpiId(String upiId) { this.upiId = upiId; }
    public String getFinancialYear() { return financialYear; }
    public void setFinancialYear(String financialYear) { this.financialYear = financialYear; }
    public Integer getFyStartMonth() { return fyStartMonth; }
    public void setFyStartMonth(Integer fyStartMonth) { this.fyStartMonth = fyStartMonth; }
    public String getCurrencyCode() { return currencyCode; }
    public void setCurrencyCode(String currencyCode) { this.currencyCode = currencyCode; }
    public String getCurrencySymbol() { return currencySymbol; }
    public void setCurrencySymbol(String currencySymbol) { this.currencySymbol = currencySymbol; }
    public String getTimezone() { return timezone; }
    public void setTimezone(String timezone) { this.timezone = timezone; }
    public String getInvoicePrefix() { return invoicePrefix; }
    public void setInvoicePrefix(String invoicePrefix) { this.invoicePrefix = invoicePrefix; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
}
