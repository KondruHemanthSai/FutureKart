package com.futurekart.order.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "shipments")
public class Shipment {
    @Id @Column(length = 36) private String id;
    @Column(name = "user_id", nullable = false, length = 36) @JsonProperty("user_id") private String userId;
    @Column(name = "tracking_number", nullable = false, unique = true, length = 50) @JsonProperty("tracking_number") private String trackingNumber;
    @Column(name = "order_id", length = 36) @JsonProperty("order_id") private String orderId;
    @Column(name = "invoice_id", length = 36) @JsonProperty("invoice_id") private String invoiceId;
    @Column(name = "customer_name", nullable = false, length = 200) @JsonProperty("customer_name") private String customerName = "Customer";
    @Column(name = "pickup_address", nullable = false, columnDefinition = "TEXT") @JsonProperty("pickup_address") private String pickupAddress;
    @Column(name = "delivery_address", nullable = false, columnDefinition = "TEXT") @JsonProperty("delivery_address") private String deliveryAddress;
    @Column(name = "package_count", nullable = false) @JsonProperty("package_count") private Integer packageCount = 1;
    @Column(name = "package_weight_kg", nullable = false) @JsonProperty("package_weight_kg") private Double packageWeightKg = 1.0;
    @Column(name = "package_dimensions", length = 60) @JsonProperty("package_dimensions") private String packageDimensions;
    @Column(name = "distance_km", nullable = false) @JsonProperty("distance_km") private Double distanceKm = 10.0;
    @Column(name = "shipping_charge", nullable = false) @JsonProperty("shipping_charge") private Double shippingCharge = 0.0;
    @Column(name = "driver_id", length = 36) @JsonProperty("driver_id") private String driverId;
    @Column(name = "driver_name", length = 150) @JsonProperty("driver_name") private String driverName;
    @Column(name = "vehicle_id", length = 36) @JsonProperty("vehicle_id") private String vehicleId;
    @Column(name = "vehicle_number", length = 40) @JsonProperty("vehicle_number") private String vehicleNumber;
    @Column(name = "scheduled_pickup_at", length = 40) @JsonProperty("scheduled_pickup_at") private String scheduledPickupAt;
    @Column(name = "estimated_delivery_date", length = 20) @JsonProperty("estimated_delivery_date") private String estimatedDeliveryDate;
    @Column(name = "delivered_at", length = 40) @JsonProperty("delivered_at") private String deliveredAt;
    @Column(nullable = false, length = 30) private String status = "CREATED";
    @Column(name = "pod_receiver_name", length = 150) @JsonProperty("pod_receiver_name") private String podReceiverName;
    @Column(name = "pod_notes", columnDefinition = "TEXT") @JsonProperty("pod_notes") private String podNotes;
    @Column(name = "pod_signature_data", columnDefinition = "MEDIUMTEXT") @JsonProperty("pod_signature_data") private String podSignatureData;
    @Column(name = "failure_reason", columnDefinition = "TEXT") @JsonProperty("failure_reason") private String failureReason;
    @Column(name = "rto_reason", columnDefinition = "TEXT") @JsonProperty("rto_reason") private String rtoReason;
    @Column(name = "reschedule_count", nullable = false) @JsonProperty("reschedule_count") private Integer rescheduleCount = 0;
    @Column(columnDefinition = "TEXT") private String notes;
    @Column(name = "created_at", nullable = false, length = 40) @JsonProperty("created_at") private String createdAt;
    @Column(name = "updated_at", nullable = false, length = 40) @JsonProperty("updated_at") private String updatedAt;
    @Column(name = "zone_code", length = 32) @JsonProperty("zone_code") private String zoneCode;
    @Column(name = "eta_minutes") @JsonProperty("eta_minutes") private Integer etaMinutes;
    @Column(name = "delivery_otp", length = 12) @JsonProperty("delivery_otp") private String deliveryOtp;
    @Column(name = "otp_verified", nullable = false) @JsonProperty("otp_verified") private boolean otpVerified = false;
    @Column(name = "pod_photo_url", columnDefinition = "MEDIUMTEXT") @JsonProperty("pod_photo_url") private String podPhotoUrl;
    @Column(name = "is_cod", nullable = false) @JsonProperty("is_cod") private boolean isCod = false;
    @Column(name = "cod_amount", nullable = false) @JsonProperty("cod_amount") private Double codAmount = 0.0;
    @Column(name = "cod_collected", nullable = false) @JsonProperty("cod_collected") private boolean codCollected = false;
    @Column(name = "cod_collected_amount", nullable = false) @JsonProperty("cod_collected_amount") private Double codCollectedAmount = 0.0;
    @Column(name = "cod_reconciled", nullable = false) @JsonProperty("cod_reconciled") private boolean codReconciled = false;
    @Column(name = "courier_partner", length = 80) @JsonProperty("courier_partner") private String courierPartner;
    @Column(name = "courier_awb", length = 100) @JsonProperty("courier_awb") private String courierAwb;
    @Column(name = "pickup_lat") @JsonProperty("pickup_lat") private Double pickupLat = 12.9716;
    @Column(name = "pickup_lng") @JsonProperty("pickup_lng") private Double pickupLng = 77.5946;
    @Column(name = "delivery_lat") @JsonProperty("delivery_lat") private Double deliveryLat = 13.0827;
    @Column(name = "delivery_lng") @JsonProperty("delivery_lng") private Double deliveryLng = 80.2707;
    @Column(name = "current_lat") @JsonProperty("current_lat") private Double currentLat = 12.9716;
    @Column(name = "current_lng") @JsonProperty("current_lng") private Double currentLng = 77.5946;
    @Column(name = "stop_sequence") @JsonProperty("stop_sequence") private Integer stopSequence;

    public String getId() { return id; } public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; } public void setUserId(String userId) { this.userId = userId; }
    public String getTrackingNumber() { return trackingNumber; } public void setTrackingNumber(String trackingNumber) { this.trackingNumber = trackingNumber; }
    public String getOrderId() { return orderId; } public void setOrderId(String orderId) { this.orderId = orderId; }
    public String getInvoiceId() { return invoiceId; } public void setInvoiceId(String invoiceId) { this.invoiceId = invoiceId; }
    public String getCustomerName() { return customerName; } public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getPickupAddress() { return pickupAddress; } public void setPickupAddress(String pickupAddress) { this.pickupAddress = pickupAddress; }
    public String getDeliveryAddress() { return deliveryAddress; } public void setDeliveryAddress(String deliveryAddress) { this.deliveryAddress = deliveryAddress; }
    public Integer getPackageCount() { return packageCount; } public void setPackageCount(Integer packageCount) { this.packageCount = packageCount; }
    public Double getPackageWeightKg() { return packageWeightKg; } public void setPackageWeightKg(Double packageWeightKg) { this.packageWeightKg = packageWeightKg; }
    public String getPackageDimensions() { return packageDimensions; } public void setPackageDimensions(String packageDimensions) { this.packageDimensions = packageDimensions; }
    public Double getDistanceKm() { return distanceKm; } public void setDistanceKm(Double distanceKm) { this.distanceKm = distanceKm; }
    public Double getShippingCharge() { return shippingCharge; } public void setShippingCharge(Double shippingCharge) { this.shippingCharge = shippingCharge; }
    public String getDriverId() { return driverId; } public void setDriverId(String driverId) { this.driverId = driverId; }
    public String getDriverName() { return driverName; } public void setDriverName(String driverName) { this.driverName = driverName; }
    public String getVehicleId() { return vehicleId; } public void setVehicleId(String vehicleId) { this.vehicleId = vehicleId; }
    public String getVehicleNumber() { return vehicleNumber; } public void setVehicleNumber(String vehicleNumber) { this.vehicleNumber = vehicleNumber; }
    public String getScheduledPickupAt() { return scheduledPickupAt; } public void setScheduledPickupAt(String scheduledPickupAt) { this.scheduledPickupAt = scheduledPickupAt; }
    public String getEstimatedDeliveryDate() { return estimatedDeliveryDate; } public void setEstimatedDeliveryDate(String estimatedDeliveryDate) { this.estimatedDeliveryDate = estimatedDeliveryDate; }
    public String getDeliveredAt() { return deliveredAt; } public void setDeliveredAt(String deliveredAt) { this.deliveredAt = deliveredAt; }
    public String getStatus() { return status; } public void setStatus(String status) { this.status = status; }
    public String getPodReceiverName() { return podReceiverName; } public void setPodReceiverName(String podReceiverName) { this.podReceiverName = podReceiverName; }
    public String getPodNotes() { return podNotes; } public void setPodNotes(String podNotes) { this.podNotes = podNotes; }
    public String getPodSignatureData() { return podSignatureData; } public void setPodSignatureData(String podSignatureData) { this.podSignatureData = podSignatureData; }
    public String getFailureReason() { return failureReason; } public void setFailureReason(String failureReason) { this.failureReason = failureReason; }
    public String getRtoReason() { return rtoReason; } public void setRtoReason(String rtoReason) { this.rtoReason = rtoReason; }
    public Integer getRescheduleCount() { return rescheduleCount; } public void setRescheduleCount(Integer rescheduleCount) { this.rescheduleCount = rescheduleCount; }
    public String getNotes() { return notes; } public void setNotes(String notes) { this.notes = notes; }
    public String getCreatedAt() { return createdAt; } public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getUpdatedAt() { return updatedAt; } public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
    public String getZoneCode() { return zoneCode; } public void setZoneCode(String zoneCode) { this.zoneCode = zoneCode; }
    public Integer getEtaMinutes() { return etaMinutes; } public void setEtaMinutes(Integer etaMinutes) { this.etaMinutes = etaMinutes; }
    public String getDeliveryOtp() { return deliveryOtp; } public void setDeliveryOtp(String deliveryOtp) { this.deliveryOtp = deliveryOtp; }
    public boolean isOtpVerified() { return otpVerified; } public void setOtpVerified(boolean otpVerified) { this.otpVerified = otpVerified; }
    public String getPodPhotoUrl() { return podPhotoUrl; } public void setPodPhotoUrl(String podPhotoUrl) { this.podPhotoUrl = podPhotoUrl; }
    public boolean isCod() { return isCod; } public void setCod(boolean cod) { isCod = cod; }
    public Double getCodAmount() { return codAmount; } public void setCodAmount(Double codAmount) { this.codAmount = codAmount; }
    public boolean isCodCollected() { return codCollected; } public void setCodCollected(boolean codCollected) { this.codCollected = codCollected; }
    public Double getCodCollectedAmount() { return codCollectedAmount; } public void setCodCollectedAmount(Double codCollectedAmount) { this.codCollectedAmount = codCollectedAmount; }
    public boolean isCodReconciled() { return codReconciled; } public void setCodReconciled(boolean codReconciled) { this.codReconciled = codReconciled; }
    public String getCourierPartner() { return courierPartner; } public void setCourierPartner(String courierPartner) { this.courierPartner = courierPartner; }
    public String getCourierAwb() { return courierAwb; } public void setCourierAwb(String courierAwb) { this.courierAwb = courierAwb; }
    public Double getPickupLat() { return pickupLat; } public void setPickupLat(Double pickupLat) { this.pickupLat = pickupLat; }
    public Double getPickupLng() { return pickupLng; } public void setPickupLng(Double pickupLng) { this.pickupLng = pickupLng; }
    public Double getDeliveryLat() { return deliveryLat; } public void setDeliveryLat(Double deliveryLat) { this.deliveryLat = deliveryLat; }
    public Double getDeliveryLng() { return deliveryLng; } public void setDeliveryLng(Double deliveryLng) { this.deliveryLng = deliveryLng; }
    public Double getCurrentLat() { return currentLat; } public void setCurrentLat(Double currentLat) { this.currentLat = currentLat; }
    public Double getCurrentLng() { return currentLng; } public void setCurrentLng(Double currentLng) { this.currentLng = currentLng; }
    public Integer getStopSequence() { return stopSequence; } public void setStopSequence(Integer stopSequence) { this.stopSequence = stopSequence; }
}
