package com.futurekart.order.controller;

import com.futurekart.order.entity.Driver;
import com.futurekart.order.entity.Shipment;
import com.futurekart.order.entity.ShipmentHistory;
import com.futurekart.order.repository.DriverRepository;
import com.futurekart.order.repository.OrderRepository;
import com.futurekart.order.repository.ShipmentHistoryRepository;
import com.futurekart.order.repository.ShipmentItemRepository;
import com.futurekart.order.repository.ShipmentRepository;
import com.futurekart.order.repository.VehicleRepository;
import com.futurekart.order.service.BillingSupportService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/driver")
public class DriverPortalController {

    public record DriverPodRequest(
            String otp,
            @NotBlank String pod_receiver_name,
            String pod_notes,
            String pod_signature_data,
            String pod_photo_url,
            Boolean cod_collected,
            Double cod_collected_amount
    ) {}

    public record DriverGpsRequest(
            @NotNull @DecimalMin("-90") @DecimalMax("90") Double latitude,
            @NotNull @DecimalMin("-180") @DecimalMax("180") Double longitude,
            @DecimalMin("0") @DecimalMax("9999.99") Double speed_kmph,
            String status_note
    ) {}

    private final DriverRepository driverRepo;
    private final VehicleRepository vehicleRepo;
    private final ShipmentRepository shipmentRepo;
    private final ShipmentItemRepository shipItemRepo;
    private final ShipmentHistoryRepository historyRepo;
    private final OrderRepository orderRepo;
    private final BillingSupportService billingSupport;
    private final JdbcTemplate jdbc;
    private static final Set<String> ACTIVE_DELIVERY = Set.of("CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "RESCHEDULED");
    private static final java.security.SecureRandom OTP_RANDOM = new java.security.SecureRandom();
    public DriverPortalController(
            DriverRepository driverRepo,
            VehicleRepository vehicleRepo,
            ShipmentRepository shipmentRepo,
            ShipmentItemRepository shipItemRepo,
            ShipmentHistoryRepository historyRepo,
            OrderRepository orderRepo,
            BillingSupportService billingSupport,
            JdbcTemplate jdbc
    ) {
        this.driverRepo = driverRepo;
        this.vehicleRepo = vehicleRepo;
        this.shipmentRepo = shipmentRepo;
        this.shipItemRepo = shipItemRepo;
        this.historyRepo = historyRepo;
        this.orderRepo = orderRepo;
        this.billingSupport = billingSupport;
        this.jdbc = jdbc;
    }

    @GetMapping("/me/parcels")
    public ResponseEntity<?> myParcels(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader("X-Actor-Id") String actorId,

            @RequestHeader("X-User-Role") String role
    ) {
        Driver driver = resolveDriverProfile(tenantId, actorId, role);
        if (driver == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of(
                    "error", "Ask your fleet administrator to link this staff login to your driver profile in Logistics → Drivers."
            ));
        }

        List<Shipment> mine = shipmentRepo.findByDriverIdAndUserIdOrderByCreatedAtDesc(driver.getId(), tenantId);
        List<String> shipIds = mine.stream().map(Shipment::getId).toList();
        Map<String, List<com.futurekart.order.entity.ShipmentItem>> itemsMap = shipIds.isEmpty() ? Map.of()
                : shipItemRepo.findByShipmentIdIn(shipIds).stream()
                    .collect(Collectors.groupingBy(com.futurekart.order.entity.ShipmentItem::getShipmentId));

        long activeCount = mine.stream().filter(s -> !Set.of("DELIVERED", "CANCELLED", "RTO_DELIVERED").contains(s.getStatus())).count();
        long outForDeliveryCount = mine.stream().filter(s -> "OUT_FOR_DELIVERY".equals(s.getStatus())).count();
        long deliveredCount = mine.stream().filter(s -> "DELIVERED".equals(s.getStatus())).count();
        double codCollectedTotal = mine.stream().filter(Shipment::isCodCollected)
                .mapToDouble(s -> s.getCodCollectedAmount() != null ? s.getCodCollectedAmount() : 0.0).sum();

        List<Map<String, Object>> parcelDtos = mine.stream().map(s -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", s.getId());
            m.put("tracking_number", s.getTrackingNumber());
            m.put("customer_name", s.getCustomerName());
            m.put("pickup_address", s.getPickupAddress());
            m.put("delivery_address", s.getDeliveryAddress());
            m.put("package_count", s.getPackageCount());
            m.put("package_weight_kg", s.getPackageWeightKg());
            m.put("distance_km", s.getDistanceKm());
            m.put("eta_minutes", s.getEtaMinutes());
            m.put("status", s.getStatus());
            m.put("vehicle_number", s.getVehicleNumber());
            m.put("is_cod", s.isCod());
            m.put("cod_amount", s.getCodAmount());
            m.put("cod_collected", s.isCodCollected());
            m.put("cod_collected_amount", s.getCodCollectedAmount());
            m.put("otp_generated", s.getDeliveryOtp() != null && !s.getDeliveryOtp().isBlank());
            m.put("otp_verified", s.isOtpVerified());
            m.put("stop_sequence", s.getStopSequence());
            m.put("current_lat", s.getCurrentLat());
            m.put("current_lng", s.getCurrentLng());
            m.put("estimated_delivery_date", s.getEstimatedDeliveryDate());
            m.put("delivered_at", s.getDeliveredAt());
            m.put("items", itemsMap.getOrDefault(s.getId(), List.of()));
            return m;
        }).toList();

        var response = new LinkedHashMap<String, Object>(Map.of(
                "driver", driver,
                "stats", Map.of(
                        "total_assigned", mine.size(),
                        "active_count", activeCount,
                        "out_for_delivery_count", outForDeliveryCount,
                        "delivered_count", deliveredCount,
                        "cod_collected_total", BillingSupportService.round2(codCollectedTotal)
                ),
                "parcels", parcelDtos
        ));
        response.put("vehicle", driver.getAssignedVehicleId() == null ? null
                : vehicleRepo.findByIdAndUserId(driver.getAssignedVehicleId(), tenantId)
                        .map(v -> Map.of("registration_number", v.getRegistrationNumber(),
                                "vehicle_type", v.getVehicleType()))
                        .orElse(null));
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/me/availability")
    @Transactional
    public ResponseEntity<?> updateMyAvailability(
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader("X-Actor-Id") String actorId,

            @RequestHeader("X-User-Role") String role,
            @RequestBody Map<String, String> body
    ) {
        Driver driver = resolveDriverProfile(tenantId, actorId, role);
        if (driver == null) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Driver profile not found"));
        String next = body.getOrDefault("availability_status", "AVAILABLE").trim().toUpperCase();
        if (!Set.of("AVAILABLE", "ON_TRIP", "OFF_DUTY").contains(next)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid availability status"));
        }
        driver.setAvailabilityStatus(next);
        driver.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(driverRepo.save(driver));
    }

    @PostMapping("/me/parcels/{shipmentId}/progress")
    @Transactional
    public ResponseEntity<?> progressParcel(
            @PathVariable String shipmentId,
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader("X-Actor-Id") String actorId,

            @RequestHeader("X-User-Role") String role,
            @RequestBody Map<String, String> body
    ) {
        Driver driver = resolveDriverProfile(tenantId, actorId, role);
        Shipment s = shipmentRepo.lockByIdAndUserId(shipmentId, tenantId)
                .orElseThrow(() -> new IllegalArgumentException("Parcel not found"));
        if (driver == null || !driver.getId().equals(s.getDriverId())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "This parcel is not assigned to you"));
        }

        String next = Objects.toString(body.get("status"), "").trim().toUpperCase(Locale.ROOT);
        boolean allowed = switch (next) {
            case "PICKED_UP" -> "CREATED".equals(s.getStatus());
            case "IN_TRANSIT" -> "PICKED_UP".equals(s.getStatus());
            case "OUT_FOR_DELIVERY" -> Set.of("CREATED", "PICKED_UP", "IN_TRANSIT", "RESCHEDULED").contains(s.getStatus());
            case "FAILED" -> ACTIVE_DELIVERY.contains(s.getStatus());
            default -> false;
        };
        if (!allowed) return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "That status change is unavailable"));
        String now = Instant.now().toString();
        s.setStatus(next);
        s.setUpdatedAt(now);

        String generatedOtp = null;
        if ("OUT_FOR_DELIVERY".equals(next)) {
            if (s.getDeliveryOtp() == null || s.getDeliveryOtp().isBlank()) {
                generatedOtp = String.format("%06d", OTP_RANDOM.nextInt(900000) + 100000);
                s.setDeliveryOtp(generatedOtp);
                s.setOtpVerified(false);
            } else {
                generatedOtp = s.getDeliveryOtp();
            }
            driver.setAvailabilityStatus("ON_TRIP");
            driver.setUpdatedAt(now);
            driverRepo.save(driver);
        }

        if ("FAILED".equals(next)) {
            s.setFailureReason(body.getOrDefault("notes", "Delivery attempt failed"));
        }

        if (s.getOrderId() != null) {
            orderRepo.findByIdAndUserId(s.getOrderId(), tenantId).ifPresent(o -> {
                o.setShipmentStatus(next);
                orderRepo.save(o);
            });
        }
        shipmentRepo.save(s);

        ShipmentHistory h = new ShipmentHistory();
        h.setId(UUID.randomUUID().toString());
        h.setShipmentId(s.getId());
        h.setStatus(next);
        h.setLocation(body.get("location"));
        h.setNotes(body.getOrDefault("notes", "Driver updated status to " + next));
        h.setCreatedAt(now);
        historyRepo.save(h);

        billingSupport.emitNotification(
                tenantId, "SHIPMENT_STATUS", "IN_APP", s.getCustomerName(),
                "Parcel " + s.getTrackingNumber() + ": " + next,
                "Driver " + driver.getName() + " updated parcel to " + next,
                "SHIPMENT", s.getId()
        );

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("shipment", s);
        if (generatedOtp != null) resp.put("delivery_otp", generatedOtp);
        return ResponseEntity.ok(resp);
    }

    @PostMapping("/me/parcels/{shipmentId}/deliver")
    @Transactional
    public ResponseEntity<?> completeParcelDelivery(
            @PathVariable String shipmentId,
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader("X-Actor-Id") String actorId,

            @RequestHeader("X-User-Role") String role,
            @Valid @RequestBody DriverPodRequest body
    ) {
        Driver driver = resolveDriverProfile(tenantId, actorId, role);
        Shipment s = shipmentRepo.lockByIdAndUserId(shipmentId, tenantId)
                .orElseThrow(() -> new IllegalArgumentException("Parcel not found"));
        if (driver == null || !driver.getId().equals(s.getDriverId())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "This parcel is not assigned to you"));
        }
        if (!"OUT_FOR_DELIVERY".equals(s.getStatus()) || s.getDeliveryOtp() == null || s.getDeliveryOtp().isBlank()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Start delivery before recording proof of delivery"));
        }
        if (body.otp() == null || !s.getDeliveryOtp().equals(body.otp().trim())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid Delivery OTP"));
        }
        if (s.isCod() && !Boolean.TRUE.equals(body.cod_collected())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Record the collected COD amount before completing delivery"));
        }
        if (Boolean.TRUE.equals(body.cod_collected())) {
            double collected = body.cod_collected_amount() != null ? body.cod_collected_amount()
                    : (s.getCodAmount() != null ? s.getCodAmount() : 0.0);
            double expected = s.getCodAmount() != null ? s.getCodAmount() : 0.0;
            if (!s.isCod() || !Double.isFinite(collected) || collected <= 0 || collected > expected) {
                return ResponseEntity.badRequest().body(Map.of("error", "COD collected amount must be greater than zero and no more than the configured COD amount"));
            }
        }
        s.setOtpVerified(true);

        String now = Instant.now().toString();
        s.setStatus("DELIVERED");
        s.setDeliveredAt(now);
        s.setPodReceiverName(body.pod_receiver_name().trim());
        s.setPodNotes(body.pod_notes());
        s.setPodSignatureData(body.pod_signature_data());
        s.setPodPhotoUrl(body.pod_photo_url());
        if (Boolean.TRUE.equals(body.cod_collected())) {
            s.setCodCollected(true);
            s.setCodCollectedAmount(body.cod_collected_amount() != null ? body.cod_collected_amount() : s.getCodAmount());
        }
        s.setUpdatedAt(now);
        shipmentRepo.save(s);

        boolean stillActive = shipmentRepo.findByDriverIdAndUserIdOrderByCreatedAtDesc(driver.getId(), tenantId).stream()
                .anyMatch(other -> !other.getId().equals(s.getId()) && !Set.of("DELIVERED", "CANCELLED", "RTO_DELIVERED").contains(other.getStatus()));
        if (!stillActive) {
            driver.setAvailabilityStatus("AVAILABLE");
            driver.setUpdatedAt(now);
            driverRepo.save(driver);
        }
        if (s.getVehicleId() != null) {
            vehicleRepo.findByIdAndUserId(s.getVehicleId(), tenantId).ifPresent(v -> {
                v.setAvailabilityStatus("AVAILABLE");
                v.setUpdatedAt(now);
                vehicleRepo.save(v);
            });
        }

        ShipmentHistory h = new ShipmentHistory();
        h.setId(UUID.randomUUID().toString());
        h.setShipmentId(s.getId());
        h.setStatus("DELIVERED");
        h.setNotes("Delivered by " + driver.getName() + " • POD received by " + s.getPodReceiverName());
        h.setCreatedAt(now);
        historyRepo.save(h);

        billingSupport.emitNotification(
                tenantId, "SHIPMENT_STATUS", "IN_APP", s.getCustomerName(),
                "Parcel Delivered: " + s.getTrackingNumber(),
                "Delivered to " + s.getPodReceiverName() + " by " + driver.getName(),
                "SHIPMENT", s.getId()
        );
        return ResponseEntity.ok(s);
    }

    @PostMapping("/me/parcels/{shipmentId}/gps")
    @Transactional
    public ResponseEntity<?> shareDriverGps(
            @PathVariable String shipmentId,
            @RequestHeader("X-User-Id") String tenantId,
            @RequestHeader("X-Actor-Id") String actorId,

            @RequestHeader("X-User-Role") String role,
            @Valid @RequestBody DriverGpsRequest body
    ) {
        Driver driver = resolveDriverProfile(tenantId, actorId, role);
        Shipment s = shipmentRepo.findByIdAndUserId(shipmentId, tenantId)
                .orElseThrow(() -> new IllegalArgumentException("Parcel not found"));
        if (driver == null || !driver.getId().equals(s.getDriverId())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "This parcel is not assigned to you"));
        }
        String now = Instant.now().toString();
        s.setCurrentLat(body.latitude());
        s.setCurrentLng(body.longitude());
        s.setUpdatedAt(now);
        shipmentRepo.save(s);

        jdbc.update(
                """
                INSERT INTO vehicle_gps_logs (id, user_id, vehicle_id, shipment_id, latitude, longitude, speed_kmph, status_note, recorded_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                UUID.randomUUID().toString(), tenantId, s.getVehicleId(), s.getId(),
                body.latitude(), body.longitude(), body.speed_kmph(),
                body.status_note() != null ? body.status_note() : ("Driver GPS update: " + driver.getName()), now
        );
        return ResponseEntity.ok(Map.of("shipment_id", shipmentId, "latitude", body.latitude(), "longitude", body.longitude(), "recorded_at", now));
    }

    private Driver resolveDriverProfile(String tenantId, String actorId, String role) {
        return "DRIVER".equals(role) ? driverRepo.findActiveLogin(tenantId, actorId).orElse(null) : null;
    }

}
