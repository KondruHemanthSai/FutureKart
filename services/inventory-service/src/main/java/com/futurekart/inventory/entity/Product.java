package com.futurekart.inventory.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "products")
public class Product {
    @Id
    @Column(length = 36)
    private String id;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(nullable = false, length = 60)
    private String sku;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "category_id", length = 36)
    @JsonProperty("category_id")
    private String categoryId;

    @Column(name = "subcategory_id", length = 36)
    @JsonProperty("subcategory_id")
    private String subcategoryId;

    @Column(name = "item_type", nullable = false, length = 20)
    @JsonProperty("item_type")
    private String itemType = "product"; // product | service

    @Column(name = "hsn_sac_code", length = 30)
    @JsonProperty("hsn_sac_code")
    private String hsnSacCode;

    @Column(name = "image_url", columnDefinition = "MEDIUMTEXT")
    @JsonProperty("image_url")
    private String imageUrl;

    @Column(nullable = false, length = 30)
    private String unit = "pcs";

    @Column(length = 200)
    private String supplier;

    @Column(name = "cost_price", nullable = false)
    @JsonProperty("cost_price")
    private Double costPrice = 0.0;

    @Column(name = "selling_price", nullable = false)
    @JsonProperty("selling_price")
    private Double sellingPrice;

    @Column(name = "wholesale_price", nullable = false)
    @JsonProperty("wholesale_price")
    private Double wholesalePrice = 0.0;

    @Column(name = "tax_rate", nullable = false)
    @JsonProperty("tax_rate")
    private Double taxRate = 5.0;

    @Column(name = "tax_exempt", nullable = false)
    @JsonProperty("tax_exempt")
    private Boolean taxExempt = false;

    @Column(name = "variants_json", columnDefinition = "TEXT")
    @JsonProperty("variants_json")
    private String variantsJson;

    @Column(name = "availability_status", nullable = false, length = 24)
    @JsonProperty("availability_status")
    private String availabilityStatus = "available"; // available | out_of_stock | discontinued

    @Column(length = 80)
    private String barcode;

    @Column(name = "opening_stock", nullable = false)
    @JsonProperty("opening_stock")
    private Integer openingStock = 0;

    @Column(name = "stock_quantity", nullable = false)
    @JsonProperty("stock_quantity")
    private Integer stockQuantity = 0;

    @Column(name = "reserved_quantity", nullable = false)
    @JsonProperty("reserved_quantity")
    private Integer reservedQuantity = 0;

    @Column(name = "low_stock_threshold", nullable = false)
    @JsonProperty("low_stock_threshold")
    private Integer lowStockThreshold = 10;

    @Column(name = "is_archived", nullable = false)
    @JsonProperty("is_archived")
    private Boolean archived = false;

    @Column(name = "user_id", nullable = false, length = 36)
    @JsonProperty("user_id")
    private String userId;

    @Column(name = "created_at", length = 40)
    @JsonProperty("created_at")
    private String createdAt;

    @Column(name = "updated_at", length = 40)
    @JsonProperty("updated_at")
    private String updatedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getCategoryId() { return categoryId; }
    public void setCategoryId(String categoryId) { this.categoryId = categoryId; }
    public String getSubcategoryId() { return subcategoryId; }
    public void setSubcategoryId(String subcategoryId) { this.subcategoryId = subcategoryId; }
    public String getItemType() { return itemType; }
    public void setItemType(String itemType) { this.itemType = itemType; }
    public String getHsnSacCode() { return hsnSacCode; }
    public void setHsnSacCode(String hsnSacCode) { this.hsnSacCode = hsnSacCode; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public String getSupplier() { return supplier; }
    public void setSupplier(String supplier) { this.supplier = supplier; }
    public Double getCostPrice() { return costPrice; }
    public void setCostPrice(Double costPrice) { this.costPrice = costPrice; }
    public Double getSellingPrice() { return sellingPrice; }
    public void setSellingPrice(Double sellingPrice) { this.sellingPrice = sellingPrice; }
    public Double getWholesalePrice() { return wholesalePrice; }
    public void setWholesalePrice(Double wholesalePrice) { this.wholesalePrice = wholesalePrice; }
    public Double getTaxRate() { return taxRate; }
    public void setTaxRate(Double taxRate) { this.taxRate = taxRate; }
    public boolean isTaxExempt() { return Boolean.TRUE.equals(taxExempt); }
    public void setTaxExempt(Boolean taxExempt) { this.taxExempt = taxExempt; }
    public String getVariantsJson() { return variantsJson; }
    public void setVariantsJson(String variantsJson) { this.variantsJson = variantsJson; }
    public String getAvailabilityStatus() { return availabilityStatus; }
    public void setAvailabilityStatus(String availabilityStatus) { this.availabilityStatus = availabilityStatus; }
    public String getBarcode() { return barcode; }
    public void setBarcode(String barcode) { this.barcode = barcode; }
    public Integer getOpeningStock() { return openingStock; }
    public void setOpeningStock(Integer openingStock) { this.openingStock = openingStock; }
    public Integer getStockQuantity() { return stockQuantity; }
    public void setStockQuantity(Integer stockQuantity) { this.stockQuantity = stockQuantity; }
    public Integer getReservedQuantity() { return reservedQuantity; }
    public void setReservedQuantity(Integer reservedQuantity) { this.reservedQuantity = reservedQuantity; }
    public Integer getLowStockThreshold() { return lowStockThreshold; }
    public void setLowStockThreshold(Integer lowStockThreshold) { this.lowStockThreshold = lowStockThreshold; }
    public boolean isArchived() { return Boolean.TRUE.equals(archived); }
    public void setArchived(Boolean archived) { this.archived = archived; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
}
