package com.futurekart.order.controller;

import com.futurekart.order.entity.*;
import com.futurekart.order.repository.*;
import com.futurekart.order.service.BillingSupportService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/shipments")
public class LogisticsController {

    public record ShipmentLineInput(
            String order_item_id,
            String product_id,
            @NotBlank String product_name,
            @Min(1) int quantity
    ) {}

    public record CreateShipmentRequest(
            String order_id,
            String invoice_id,
            String customer_name,
            @NotBlank(message = "Pickup address is required") String pickup_address,
            @NotBlank(message = "Delivery address is required") String delivery_address,
            @Min(1) Integer package_count,
            @DecimalMin("0.01") Double package_weight_kg,
            String package_dimensions,
            @DecimalMin("0.0") Double distance_km,
            Double shipping_charge,
            String driver_id,
            String vehicle_id,
            String scheduled_pickup_at,
            String estimated_delivery_date,
            String notes,
            @Valid List<ShipmentLineInput> items
    ) {}

    public record AssignFleetRequest(String driver_id, String vehicle_id, String scheduled_pickup_at, String estimated_delivery_date) {}

    public record StatusUpdateRequest(
            @NotBlank String status,
            String location,
            String notes,
            String pod_receiver_name,
            String pod_notes,
            String pod_signature_data,
            String failure_reason,
            String rto_reason,
            String new_estimated_delivery_date
    ) {}

    private static final Set<String> TERMINAL_STATUSES = Set.of("DELIVERED", "CANCELLED", "RTO_DELIVERED");

    private final ShipmentRepository shipmentRepo;
    private final ShipmentItemRepository shipItemRepo;
    private final ShipmentHistoryRepository historyRepo;
    private final DriverRepository driverRepo;
    private final VehicleRepository vehicleRepo;
    private final OrderRepository orderRepo;
    private final BillingSupportService billingSupport;

    public LogisticsController(
            ShipmentRepository shipmentRepo,
            ShipmentItemRepository shipItemRepo,
            ShipmentHistoryRepository historyRepo,
            DriverRepository driverRepo,
            VehicleRepository vehicleRepo,
            OrderRepository orderRepo,
            BillingSupportService billingSupport
    ) {
        this.shipmentRepo = shipmentRepo;
        this.shipItemRepo = shipItemRepo;
        this.historyRepo = historyRepo;
        this.driverRepo = driverRepo;
        this.vehicleRepo = vehicleRepo;
        this.orderRepo = orderRepo;
        this.billingSupport = billingSupport;
    }

    @GetMapping
    public List<Map<String, Object>> list(
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "search", required = false) String search
    ) {
        String q = search != null ? search.trim().toLowerCase() : "";
        List<Shipment> list = shipmentRepo.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(s -> status == null || status.isBlank() || "all".equalsIgnoreCase(status) || status.equalsIgnoreCase(s.getStatus()))
                .filter(s -> q.isEmpty()
                        || s.getTrackingNumber().toLowerCase().contains(q)
                        || s.getCustomerName().toLowerCase().contains(q)
                        || (s.getDriverName() != null && s.getDriverName().toLowerCase().contains(q)))
                .toList();
        if (list.isEmpty()) return List.of();

        List<String> ids = list.stream().map(Shipment::getId).toList();
        Map<String, List<ShipmentItem>> itemsByShip = shipItemRepo.findByShipmentIdIn(ids).stream()
                .collect(Collectors.groupingBy(ShipmentItem::getShipmentId));

        return list.stream().map(s -> toDto(s, itemsByShip.getOrDefault(s.getId(), List.of()))).toList();
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getDetail(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        Optional<Shipment> opt = shipmentRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(Map.of(
                "shipment", opt.get(),
                "items", shipItemRepo.findByShipmentId(id),
                "history", historyRepo.findByShipmentIdOrderByCreatedAtDesc(id)
        ));
    }

    @GetMapping("/track/{trackingNumber}")
    public ResponseEntity<?> trackPublic(@PathVariable String trackingNumber) {
        Optional<Shipment> opt = shipmentRepo.findByTrackingNumber(trackingNumber.trim().toUpperCase());
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        Shipment s = opt.get();
        var timeline = historyRepo.findByShipmentIdOrderByCreatedAtDesc(s.getId()).stream()
                .map(event -> Map.of("id", event.getId(), "status", event.getStatus(), "created_at", event.getCreatedAt()))
                .toList();
        Map<String, Object> tracking = new LinkedHashMap<>();
        tracking.put("tracking_number", s.getTrackingNumber());
        tracking.put("status", s.getStatus());
        tracking.put("estimated_delivery_date", s.getEstimatedDeliveryDate());
        tracking.put("delivered_at", s.getDeliveredAt());
        tracking.put("eta_minutes", s.getEtaMinutes());
        tracking.put("courier_partner", s.getCourierPartner());
        tracking.put("courier_awb", s.getCourierAwb());
        tracking.put("history", timeline);
        return ResponseEntity.ok(tracking);
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> create(
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody CreateShipmentRequest body
    ) {
        String now = Instant.now().toString();
        String id = UUID.randomUUID().toString();
        String tracking = String.format("FK-TRK-%s-%04d",
                LocalDate.now().toString().replace("-", ""),
                new Random().nextInt(9000) + 1000);

        double weight = body.package_weight_kg() != null ? body.package_weight_kg() : 1.0;
        double dist = body.distance_km() != null ? body.distance_km() : 10.0;
        double charge = body.shipping_charge() != null && body.shipping_charge() >= 0
                ? BillingSupportService.round2(body.shipping_charge())
                : BillingSupportService.round2(50.0 + (weight * 15.0) + (dist * 3.0));

        Shipment s = new Shipment();
        s.setId(id);
        s.setUserId(userId);
        s.setTrackingNumber(tracking);
        s.setOrderId(trimOrNull(body.order_id()));
        s.setInvoiceId(trimOrNull(body.invoice_id()));
        s.setCustomerName(body.customer_name() != null && !body.customer_name().isBlank() ? body.customer_name().trim() : "Customer");
        s.setPickupAddress(body.pickup_address().trim());
        s.setDeliveryAddress(body.delivery_address().trim());
        s.setPackageCount(body.package_count() != null ? body.package_count() : 1);
        s.setPackageWeightKg(BillingSupportService.round2(weight));
        s.setPackageDimensions(trimOrNull(body.package_dimensions()));
        s.setDistanceKm(BillingSupportService.round2(dist));
        s.setShippingCharge(charge);
        s.setScheduledPickupAt(trimOrNull(body.scheduled_pickup_at()));
        s.setEstimatedDeliveryDate(body.estimated_delivery_date() != null && !body.estimated_delivery_date().isBlank()
                ? body.estimated_delivery_date() : LocalDate.now().plusDays(3).toString());
        s.setStatus("CREATED");
        s.setNotes(body.notes());
        s.setCreatedAt(now);
        s.setUpdatedAt(now);

        assignFleetInternal(s, userId, body.driver_id(), body.vehicle_id());
        shipmentRepo.save(s);

        List<ShipmentItem> savedItems = new ArrayList<>();
        if (body.items() != null) {
            for (ShipmentLineInput li : body.items()) {
                ShipmentItem si = new ShipmentItem();
                si.setId(UUID.randomUUID().toString());
                si.setShipmentId(id);
                si.setOrderItemId(li.order_item_id());
                si.setProductId(li.product_id());
                si.setProductName(li.product_name().trim());
                si.setQuantity(li.quantity());
                savedItems.add(shipItemRepo.save(si));
            }
        }

        if (s.getOrderId() != null) {
            orderRepo.findByIdAndUserId(s.getOrderId(), userId).ifPresent(o -> {
                o.setShipmentStatus("SHIPMENT_CREATED");
                orderRepo.save(o);
            });
        }

        logHistory(id, "CREATED", "Origin Warehouse", "Shipment created (" + tracking + ")");
        return ResponseEntity.status(HttpStatus.CREATED).body(toDto(s, savedItems));
    }

    @PostMapping("/{id}/assign")
    @Transactional
    public ResponseEntity<?> assignFleet(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestBody AssignFleetRequest body
    ) {
        Shipment s = shipmentRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found"));
        if (TERMINAL_STATUSES.contains(s.getStatus())) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Completed or cancelled shipments cannot be reassigned"));
        }
        releaseFleetIfAssigned(s, userId, body.driver_id() != null, body.vehicle_id() != null);
        if (body.driver_id() != null) {
            s.setDriverId(null);
            s.setDriverName(null);
        }
        if (body.vehicle_id() != null) {
            s.setVehicleId(null);
            s.setVehicleNumber(null);
        }
        assignFleetInternal(s, userId, body.driver_id(), body.vehicle_id());
        if (body.scheduled_pickup_at() != null) s.setScheduledPickupAt(body.scheduled_pickup_at());
        if (body.estimated_delivery_date() != null) s.setEstimatedDeliveryDate(body.estimated_delivery_date());
        s.setUpdatedAt(Instant.now().toString());
        shipmentRepo.save(s);
        logHistory(id, s.getStatus(), "Dispatch Hub",
                "Assigned driver: " + (s.getDriverName() != null ? s.getDriverName() : "None")
                        + ", vehicle: " + (s.getVehicleNumber() != null ? s.getVehicleNumber() : "None"));
        return ResponseEntity.ok(s);
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public ResponseEntity<?> updateStatus(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody StatusUpdateRequest body
    ) {
        Shipment s = shipmentRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found"));
        String next = body.status().trim().toUpperCase();
        String now = Instant.now().toString();

        s.setStatus(next);
        s.setUpdatedAt(now);

        if ("DELIVERED".equals(next)) {
            s.setDeliveredAt(now);
            s.setPodReceiverName(trimOrNull(body.pod_receiver_name()));
            s.setPodNotes(trimOrNull(body.pod_notes()));
            s.setPodSignatureData(body.pod_signature_data());
        } else if ("FAILED".equals(next)) {
            s.setFailureReason(trimOrNull(body.failure_reason()));
        } else if ("RESCHEDULED".equals(next)) {
            s.setRescheduleCount((s.getRescheduleCount() != null ? s.getRescheduleCount() : 0) + 1);
            if (body.new_estimated_delivery_date() != null && !body.new_estimated_delivery_date().isBlank()) {
                s.setEstimatedDeliveryDate(body.new_estimated_delivery_date());
            }
        } else if ("RTO_INITIATED".equals(next)) {
            s.setRtoReason(trimOrNull(body.rto_reason()));
        }

        if (TERMINAL_STATUSES.contains(next)) {
            releaseFleetIfAssigned(s, userId);
        }

        if (s.getOrderId() != null) {
            orderRepo.findByIdAndUserId(s.getOrderId(), userId).ifPresent(o -> {
                o.setShipmentStatus(next);
                orderRepo.save(o);
            });
        }

        shipmentRepo.save(s);
        logHistory(id, next, body.location(), body.notes() != null ? body.notes()
                : ("DELIVERED".equals(next) ? "POD recorded by " + (s.getPodReceiverName() != null ? s.getPodReceiverName() : "Recipient") : "Status updated to " + next));
        billingSupport.emitNotification(
                userId,
                "SHIPMENT_STATUS",
                "IN_APP",
                s.getCustomerName(),
                "Shipment " + s.getTrackingNumber() + ": " + next,
                "Shipment for " + s.getCustomerName() + " transitioned to " + next,
                "SHIPMENT",
                s.getId()
        );
        return ResponseEntity.ok(s);
    }

    private void assignFleetInternal(Shipment s, String userId, String driverId, String vehicleId) {
        if (driverId != null && !driverId.isBlank()) {
            Driver d = driverRepo.findByIdAndUserId(driverId, userId)
                    .orElseThrow(() -> new IllegalArgumentException("Driver not found"));
            s.setDriverId(d.getId());
            s.setDriverName(d.getName());
            d.setAvailabilityStatus("ON_TRIP");
            d.setUpdatedAt(Instant.now().toString());
            driverRepo.save(d);
        }
        if (vehicleId != null && !vehicleId.isBlank()) {
            Vehicle v = vehicleRepo.findByIdAndUserId(vehicleId, userId)
                    .orElseThrow(() -> new IllegalArgumentException("Vehicle not found"));
            if (v.getCapacityKg() != null && s.getPackageWeightKg() != null && s.getPackageWeightKg() > v.getCapacityKg()) {
                throw new IllegalArgumentException("Vehicle capacity (" + v.getCapacityKg() + " kg) exceeded by shipment weight (" + s.getPackageWeightKg() + " kg)");
            }
            s.setVehicleId(v.getId());
            s.setVehicleNumber(v.getRegistrationNumber());
            v.setAvailabilityStatus("IN_USE");
            v.setUpdatedAt(Instant.now().toString());
            vehicleRepo.save(v);
        }
    }

    private void releaseFleetIfAssigned(Shipment s, String userId) {
        releaseFleetIfAssigned(s, userId, true, true);
    }

    private void releaseFleetIfAssigned(Shipment s, String userId, boolean releaseDriver, boolean releaseVehicle) {
        String now = Instant.now().toString();
        if (releaseDriver && s.getDriverId() != null
                && shipmentRepo.findByDriverIdAndUserIdOrderByCreatedAtDesc(s.getDriverId(), userId).stream()
                    .noneMatch(other -> !s.getId().equals(other.getId()) && !TERMINAL_STATUSES.contains(other.getStatus()))) {
            driverRepo.findByIdAndUserId(s.getDriverId(), userId).ifPresent(d -> {
                if ("ON_TRIP".equals(d.getAvailabilityStatus())) {
                    d.setAvailabilityStatus("AVAILABLE");
                    d.setUpdatedAt(now);
                    driverRepo.save(d);
                }
            });
        }
        if (releaseVehicle && s.getVehicleId() != null
                && shipmentRepo.findByVehicleIdAndUserIdOrderByCreatedAtDesc(s.getVehicleId(), userId).stream()
                    .noneMatch(other -> !s.getId().equals(other.getId()) && !TERMINAL_STATUSES.contains(other.getStatus()))) {
            vehicleRepo.findByIdAndUserId(s.getVehicleId(), userId).ifPresent(v -> {
                if ("IN_USE".equals(v.getAvailabilityStatus())) {
                    v.setAvailabilityStatus("AVAILABLE");
                    v.setUpdatedAt(now);
                    vehicleRepo.save(v);
                }
            });
        }
    }

    private void logHistory(String shipmentId, String status, String location, String notes) {
        ShipmentHistory h = new ShipmentHistory();
        h.setId(UUID.randomUUID().toString());
        h.setShipmentId(shipmentId);
        h.setStatus(status);
        h.setLocation(trimOrNull(location));
        h.setNotes(trimOrNull(notes));
        h.setCreatedAt(Instant.now().toString());
        historyRepo.save(h);
    }

    private Map<String, Object> toDto(Shipment s, List<ShipmentItem> items) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("tracking_number", s.getTrackingNumber());
        m.put("order_id", s.getOrderId());
        m.put("invoice_id", s.getInvoiceId());
        m.put("customer_name", s.getCustomerName());
        m.put("pickup_address", s.getPickupAddress());
        m.put("delivery_address", s.getDeliveryAddress());
        m.put("package_count", s.getPackageCount());
        m.put("package_weight_kg", s.getPackageWeightKg());
        m.put("package_dimensions", s.getPackageDimensions());
        m.put("distance_km", s.getDistanceKm());
        m.put("shipping_charge", s.getShippingCharge());
        m.put("driver_id", s.getDriverId());
        m.put("driver_name", s.getDriverName());
        m.put("vehicle_id", s.getVehicleId());
        m.put("vehicle_number", s.getVehicleNumber());
        m.put("scheduled_pickup_at", s.getScheduledPickupAt());
        m.put("estimated_delivery_date", s.getEstimatedDeliveryDate());
        m.put("delivered_at", s.getDeliveredAt());
        m.put("status", s.getStatus());
        m.put("pod_receiver_name", s.getPodReceiverName());
        m.put("pod_notes", s.getPodNotes());
        m.put("failure_reason", s.getFailureReason());
        m.put("rto_reason", s.getRtoReason());
        m.put("reschedule_count", s.getRescheduleCount());
        m.put("notes", s.getNotes());
        m.put("created_at", s.getCreatedAt());
        m.put("zone_code", s.getZoneCode());
        m.put("eta_minutes", s.getEtaMinutes());
        m.put("otp_verified", s.isOtpVerified());
        m.put("is_cod", s.isCod());
        m.put("cod_amount", s.getCodAmount());
        m.put("cod_collected", s.isCodCollected());
        m.put("cod_collected_amount", s.getCodCollectedAmount());
        m.put("cod_reconciled", s.isCodReconciled());
        m.put("courier_partner", s.getCourierPartner());
        m.put("courier_awb", s.getCourierAwb());
        m.put("pickup_lat", s.getPickupLat());
        m.put("pickup_lng", s.getPickupLng());
        m.put("delivery_lat", s.getDeliveryLat());
        m.put("delivery_lng", s.getDeliveryLng());
        m.put("current_lat", s.getCurrentLat());
        m.put("current_lng", s.getCurrentLng());
        m.put("stop_sequence", s.getStopSequence());
        m.put("items", items);
        return m;
    }

    private String trimOrNull(String v) {
        return (v != null && !v.isBlank()) ? v.trim() : null;
    }
}
