package com.futurekart.order.controller;

import com.futurekart.order.entity.*;
import com.futurekart.order.repository.*;
import com.futurekart.order.service.BillingSupportService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/logistics")
public class AdvancedLogisticsController {

    public record ZoneRequest(
            @NotBlank String zone_code,
            @NotBlank String zone_name,
            String cities_csv,
            @NotNull @DecimalMin("0.0") Double base_charge,
            @NotNull @DecimalMin("0.0") Double per_kg_charge,
            @NotNull @DecimalMin("0.0") Double per_km_charge
    ) {}

    public record RateCardRequest(
            @NotBlank String card_name,
            String pricing_model,
            Double min_weight_kg,
            Double max_weight_kg,
            Double min_distance_km,
            Double max_distance_km,
            String zone_code,
            @NotNull @DecimalMin("0.0") Double flat_fee,
            @NotNull @DecimalMin("0.0") Double per_kg_rate,
            @NotNull @DecimalMin("0.0") Double per_km_rate
    ) {}

    public record GpsPingRequest(
            @NotNull Double latitude,
            @NotNull Double longitude,
            Double speed_kmph,
            String status_note
    ) {}

    public record VerifyPodRequest(
            String otp,
            @NotBlank String pod_receiver_name,
            String pod_notes,
            String pod_signature_data,
            String pod_photo_url,
            Boolean cod_collected,
            Double cod_collected_amount
    ) {}

    private final JdbcTemplate jdbc;
    private final ShipmentRepository shipmentRepo;
    private final DriverRepository driverRepo;
    private final VehicleRepository vehicleRepo;
    private final InvoiceRepository invoiceRepo;
    private final PaymentRepository paymentRepo;
    private final PaymentAllocationRepository allocRepo;
    private final BillingSupportService billingSupport;

    public AdvancedLogisticsController(
            JdbcTemplate jdbc,
            ShipmentRepository shipmentRepo,
            DriverRepository driverRepo,
            VehicleRepository vehicleRepo,
            InvoiceRepository invoiceRepo,
            PaymentRepository paymentRepo,
            PaymentAllocationRepository allocRepo,
            BillingSupportService billingSupport
    ) {
        this.jdbc = jdbc;
        this.shipmentRepo = shipmentRepo;
        this.driverRepo = driverRepo;
        this.vehicleRepo = vehicleRepo;
        this.invoiceRepo = invoiceRepo;
        this.paymentRepo = paymentRepo;
        this.allocRepo = allocRepo;
        this.billingSupport = billingSupport;
    }

    // ----------------------------------------------------------
    // DELIVERY ZONES & CONFIGURABLE RATE CARDS
    // ----------------------------------------------------------
    @GetMapping("/zones")
    public List<Map<String, Object>> listZones(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList("SELECT * FROM delivery_zones WHERE user_id = ? ORDER BY zone_code ASC", userId);
    }

    @PostMapping("/zones")
    public ResponseEntity<?> createZone(@RequestHeader("X-User-Id") String userId, @Valid @RequestBody ZoneRequest body) {
        String id = UUID.randomUUID().toString();
        jdbc.update(
                """
                INSERT INTO delivery_zones (id, user_id, zone_code, zone_name, cities_csv, base_charge, per_kg_charge, per_km_charge, is_active, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?)
                """,
                id, userId, body.zone_code().trim().toUpperCase(), body.zone_name().trim(),
                body.cities_csv(), body.base_charge(), body.per_kg_charge(), body.per_km_charge(), Instant.now().toString()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM delivery_zones WHERE id = ?", id));
    }

    @DeleteMapping("/zones/{id}")
    public Map<String, Boolean> deleteZone(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        return Map.of("deleted", jdbc.update("DELETE FROM delivery_zones WHERE id = ? AND user_id = ?", id, userId) > 0);
    }

    @GetMapping("/rate-cards")
    public List<Map<String, Object>> listRateCards(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList("SELECT * FROM shipping_rate_cards WHERE user_id = ? ORDER BY card_name ASC", userId);
    }

    @PostMapping("/rate-cards")
    public ResponseEntity<?> createRateCard(@RequestHeader("X-User-Id") String userId, @Valid @RequestBody RateCardRequest body) {
        String id = UUID.randomUUID().toString();
        jdbc.update(
                """
                INSERT INTO shipping_rate_cards (id, user_id, card_name, pricing_model, min_weight_kg, max_weight_kg,
                    min_distance_km, max_distance_km, zone_code, flat_fee, per_kg_rate, per_km_rate, is_active, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?)
                """,
                id, userId, body.card_name().trim(),
                body.pricing_model() != null ? body.pricing_model().toUpperCase() : "HYBRID",
                body.min_weight_kg() != null ? body.min_weight_kg() : 0.0,
                body.max_weight_kg() != null ? body.max_weight_kg() : 5000.0,
                body.min_distance_km() != null ? body.min_distance_km() : 0.0,
                body.max_distance_km() != null ? body.max_distance_km() : 10000.0,
                body.zone_code() != null && !body.zone_code().isBlank() ? body.zone_code().trim().toUpperCase() : null,
                body.flat_fee(), body.per_kg_rate(), body.per_km_rate(), Instant.now().toString()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM shipping_rate_cards WHERE id = ?", id));
    }

    @DeleteMapping("/rate-cards/{id}")
    public Map<String, Boolean> deleteRateCard(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        return Map.of("deleted", jdbc.update("DELETE FROM shipping_rate_cards WHERE id = ? AND user_id = ?", id, userId) > 0);
    }

    @PostMapping("/calculate-quote")
    public Map<String, Object> calculateShippingQuote(
            @RequestHeader("X-User-Id") String userId,
            @RequestBody Map<String, Object> body
    ) {
        double weight = body.get("weight_kg") != null ? ((Number) body.get("weight_kg")).doubleValue() : 1.0;
        double distance = body.get("distance_km") != null ? ((Number) body.get("distance_km")).doubleValue() : 10.0;
        if (body.get("pickup_lat") != null && body.get("pickup_lng") != null && body.get("delivery_lat") != null && body.get("delivery_lng") != null) {
            distance = haversineKm(
                    ((Number) body.get("pickup_lat")).doubleValue(),
                    ((Number) body.get("pickup_lng")).doubleValue(),
                    ((Number) body.get("delivery_lat")).doubleValue(),
                    ((Number) body.get("delivery_lng")).doubleValue()
            );
        }
        String zoneCode = body.get("zone_code") != null ? String.valueOf(body.get("zone_code")).trim().toUpperCase() : "";

        double base = 50.0, perKg = 15.0, perKm = 3.0;
        String source = "DEFAULT_TARIFF";

        if (!zoneCode.isBlank()) {
            List<Map<String, Object>> z = jdbc.queryForList(
                    "SELECT * FROM delivery_zones WHERE user_id = ? AND zone_code = ? AND is_active = TRUE", userId, zoneCode);
            if (!z.isEmpty()) {
                base = ((Number) z.get(0).get("base_charge")).doubleValue();
                perKg = ((Number) z.get(0).get("per_kg_charge")).doubleValue();
                perKm = ((Number) z.get(0).get("per_km_charge")).doubleValue();
                source = "ZONE:" + zoneCode;
            }
        }

        List<Map<String, Object>> cards = jdbc.queryForList(
                """
                SELECT * FROM shipping_rate_cards
                WHERE user_id = ? AND is_active = TRUE
                  AND ? BETWEEN min_weight_kg AND max_weight_kg
                  AND ? BETWEEN min_distance_km AND max_distance_km
                ORDER BY created_at DESC LIMIT 1
                """,
                userId, weight, distance
        );
        if (!cards.isEmpty()) {
            Map<String, Object> card = cards.get(0);
            if (card.get("zone_code") == null || zoneCode.equals(card.get("zone_code"))) {
                base = ((Number) card.get("flat_fee")).doubleValue();
                perKg = ((Number) card.get("per_kg_rate")).doubleValue();
                perKm = ((Number) card.get("per_km_rate")).doubleValue();
                source = "RATE_CARD:" + card.get("card_name");
            }
        }

        double weightCharge = BillingSupportService.round2(weight * perKg);
        double distanceCharge = BillingSupportService.round2(distance * perKm);
        double totalCharge = BillingSupportService.round2(base + weightCharge + distanceCharge);
        int etaMinutes = Math.max(20, (int) Math.round((distance / 42.0) * 60.0) + 15);

        return Map.of(
                "pricing_source", source,
                "distance_km", BillingSupportService.round2(distance),
                "weight_kg", weight,
                "base_fee", base,
                "weight_charge", weightCharge,
                "distance_charge", distanceCharge,
                "total_shipping_charge", totalCharge,
                "eta_minutes", etaMinutes
        );
    }

    // ----------------------------------------------------------
    // LIVE GPS TRACKING, INTERACTIVE MAP & MULTI-STOP ROUTE OPTIMIZATION
    // ----------------------------------------------------------
    @PostMapping("/shipments/{id}/gps")
    @Transactional
    public ResponseEntity<?> updateGps(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody GpsPingRequest body
    ) {
        Shipment s = shipmentRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found"));
        String now = Instant.now().toString();
        s.setCurrentLat(body.latitude());
        s.setCurrentLng(body.longitude());
        double destLat = s.getDeliveryLat() != null ? s.getDeliveryLat() : 13.0827;
        double destLng = s.getDeliveryLng() != null ? s.getDeliveryLng() : 80.2707;
        double remKm = haversineKm(body.latitude(), body.longitude(), destLat, destLng);
        double speed = body.speed_kmph() != null && body.speed_kmph() > 5 ? body.speed_kmph() : 40.0;
        int etaMins = Math.max(5, (int) Math.round((remKm / speed) * 60.0));
        s.setEtaMinutes(etaMins);
        s.setUpdatedAt(now);
        shipmentRepo.save(s);

        jdbc.update(
                """
                INSERT INTO vehicle_gps_logs (id, user_id, vehicle_id, shipment_id, latitude, longitude, speed_kmph, status_note, recorded_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                UUID.randomUUID().toString(), userId, s.getVehicleId(), id, body.latitude(), body.longitude(), speed, body.status_note(), now
        );
        return ResponseEntity.ok(Map.of(
                "shipment_id", id,
                "current_lat", body.latitude(),
                "current_lng", body.longitude(),
                "remaining_km", BillingSupportService.round2(remKm),
                "eta_minutes", etaMins
        ));
    }

    @GetMapping("/shipments/{id}/gps")
    public List<Map<String, Object>> gpsTrail(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList(
                "SELECT * FROM vehicle_gps_logs WHERE shipment_id = ? AND user_id = ? ORDER BY recorded_at DESC LIMIT 50",
                id, userId
        );
    }

    @GetMapping("/live-map")
    public List<Map<String, Object>> liveMap(@RequestHeader("X-User-Id") String userId) {
        return shipmentRepo.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(s -> !"CANCELLED".equalsIgnoreCase(s.getStatus()))
                .map(s -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", s.getId());
                    m.put("tracking_number", s.getTrackingNumber());
                    m.put("customer_name", s.getCustomerName());
                    m.put("status", s.getStatus());
                    m.put("pickup_lat", s.getPickupLat() != null ? s.getPickupLat() : 12.9716);
                    m.put("pickup_lng", s.getPickupLng() != null ? s.getPickupLng() : 77.5946);
                    m.put("delivery_lat", s.getDeliveryLat() != null ? s.getDeliveryLat() : 13.0827);
                    m.put("delivery_lng", s.getDeliveryLng() != null ? s.getDeliveryLng() : 80.2707);
                    m.put("current_lat", s.getCurrentLat() != null ? s.getCurrentLat() : 12.9716);
                    m.put("current_lng", s.getCurrentLng() != null ? s.getCurrentLng() : 77.5946);
                    m.put("eta_minutes", s.getEtaMinutes());
                    m.put("stop_sequence", s.getStopSequence());
                    m.put("vehicle_number", s.getVehicleNumber());
                    return m;
                }).toList();
    }

    @PostMapping("/optimize-route")
    @Transactional
    public Map<String, Object> optimizeMultiStopRoute(
            @RequestHeader("X-User-Id") String userId,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        double curLat = body != null && body.get("depot_lat") != null ? ((Number) body.get("depot_lat")).doubleValue() : 12.9716;
        double curLng = body != null && body.get("depot_lng") != null ? ((Number) body.get("depot_lng")).doubleValue() : 77.5946;

        List<Shipment> candidates = shipmentRepo.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(s -> !Set.of("DELIVERED", "CANCELLED", "RTO_DELIVERED").contains(s.getStatus()))
                .toList();

        List<Shipment> remaining = new ArrayList<>(candidates);
        List<Map<String, Object>> orderedStops = new ArrayList<>();
        double totalDistance = 0.0;
        int seq = 1;

        while (!remaining.isEmpty()) {
            Shipment best = null;
            double bestDist = Double.MAX_VALUE;
            for (Shipment s : remaining) {
                double lat = s.getDeliveryLat() != null ? s.getDeliveryLat() : 13.0827 + (seq * 0.03);
                double lng = s.getDeliveryLng() != null ? s.getDeliveryLng() : 80.2707 + (seq * 0.02);
                double d = haversineKm(curLat, curLng, lat, lng);
                if (d < bestDist) {
                    bestDist = d;
                    best = s;
                }
            }
            if (best == null) break;
            best.setStopSequence(seq);
            totalDistance += bestDist;
            curLat = best.getDeliveryLat() != null ? best.getDeliveryLat() : 13.0827;
            curLng = best.getDeliveryLng() != null ? best.getDeliveryLng() : 80.2707;
            int stopEta = Math.max(15, (int) Math.round((totalDistance / 40.0) * 60.0));
            best.setEtaMinutes(stopEta);
            shipmentRepo.save(best);

            orderedStops.add(Map.of(
                    "stop_sequence", seq,
                    "shipment_id", best.getId(),
                    "tracking_number", best.getTrackingNumber(),
                    "customer_name", best.getCustomerName(),
                    "delivery_address", best.getDeliveryAddress(),
                    "leg_distance_km", BillingSupportService.round2(bestDist),
                    "cumulative_eta_minutes", stopEta
            ));
            remaining.remove(best);
            seq++;
        }

        return Map.of(
                "stops_count", orderedStops.size(),
                "total_distance_km", BillingSupportService.round2(totalDistance),
                "estimated_total_minutes", Math.max(0, (int) Math.round((totalDistance / 40.0) * 60.0)),
                "stops", orderedStops
        );
    }

    // ----------------------------------------------------------
    // DELIVERY OTP, SIGNATURE + PHOTO POD, COD MANAGEMENT & RECONCILIATION
    // ----------------------------------------------------------
    @PostMapping("/shipments/{id}/generate-otp")
    @Transactional
    public Map<String, Object> generateOtp(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        Shipment s = shipmentRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found"));
        String otp = String.format("%06d", new Random().nextInt(900000) + 100000);
        s.setDeliveryOtp(otp);
        s.setOtpVerified(false);
        s.setUpdatedAt(Instant.now().toString());
        shipmentRepo.save(s);
        return Map.of("shipment_id", id, "tracking_number", s.getTrackingNumber(), "delivery_otp", otp);
    }

    @PostMapping("/shipments/{id}/verify-pod")
    @Transactional
    public ResponseEntity<?> verifyOtpAndPod(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody VerifyPodRequest body
    ) {
        Shipment s = shipmentRepo.lockByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found"));
        if ("DELIVERED".equalsIgnoreCase(s.getStatus())) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Shipment is already delivered"));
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
        if (s.getDeliveryOtp() != null && !s.getDeliveryOtp().isBlank()) {
            if (body.otp() == null || !s.getDeliveryOtp().equals(body.otp().trim())) {
                return ResponseEntity.badRequest().body(Map.of("error", "Invalid delivery OTP"));
            }
            s.setOtpVerified(true);
        }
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
        if (s.getDriverId() != null) {
            driverRepo.findByIdAndUserId(s.getDriverId(), userId).ifPresent(d -> {
                d.setAvailabilityStatus("AVAILABLE");
                driverRepo.save(d);
            });
        }
        if (s.getVehicleId() != null) {
            vehicleRepo.findByIdAndUserId(s.getVehicleId(), userId).ifPresent(v -> {
                v.setAvailabilityStatus("AVAILABLE");
                vehicleRepo.save(v);
            });
        }
        return ResponseEntity.ok(shipmentRepo.save(s));
    }

    @PostMapping("/shipments/{id}/cod-setup")
    @Transactional
    public ResponseEntity<?> configureCod(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestBody Map<String, Object> body
    ) {
        Shipment s = shipmentRepo.lockByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found"));
        if (s.isCodCollected() || s.isCodReconciled() || "DELIVERED".equalsIgnoreCase(s.getStatus())) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "COD cannot be changed after collection or delivery"));
        }
        boolean cod = body.get("is_cod") == null || Boolean.parseBoolean(String.valueOf(body.get("is_cod")));
        double amt = body.get("cod_amount") != null ? ((Number) body.get("cod_amount")).doubleValue() : 0.0;
        if (!Double.isFinite(amt) || amt < 0 || (cod && amt <= 0) || (!cod && amt != 0)) {
            return ResponseEntity.badRequest().body(Map.of("error", "COD amount must be positive for COD shipments and zero when COD is disabled"));
        }
        s.setCod(cod);
        s.setCodAmount(amt);
        s.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(shipmentRepo.save(s));
    }

    @PostMapping("/shipments/{id}/cod-reconcile")
    @Transactional
    public ResponseEntity<?> reconcileCod(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        Shipment s = shipmentRepo.lockByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found"));
        if (!s.isCod() || !s.isCodCollected()) {
            return ResponseEntity.badRequest().body(Map.of("error", "COD has not been collected for this shipment"));
        }
        if (s.isCodReconciled()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "COD is already reconciled"));
        }
        double amt = s.getCodCollectedAmount() != null ? s.getCodCollectedAmount() : 0.0;
        double expected = s.getCodAmount() != null ? s.getCodAmount() : 0.0;
        if (!Double.isFinite(amt) || amt <= 0 || amt > expected) {
            return ResponseEntity.badRequest().body(Map.of("error", "Collected COD amount is outside the configured amount"));
        }
        if (s.getInvoiceId() == null || s.getInvoiceId().isBlank()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Link this COD shipment to its issued invoice before reconciliation"));
        }
        Invoice inv = invoiceRepo.lockByIdAndUserId(s.getInvoiceId(), userId)
                .orElse(null);
        if (inv == null) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "The linked invoice is unavailable for reconciliation"));
        }
        if (!Set.of("SALES", "DEBIT_NOTE").contains(inv.getDocType())
                || Set.of("DRAFT", "CANCELLED", "PROFORMA").contains(inv.getStatus().toUpperCase(Locale.ROOT))) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "COD can only be reconciled against an issued collectible invoice"));
        }
        double balance = inv.getBalanceDue() != null ? inv.getBalanceDue() : 0.0;
        if (balance <= 0.01) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "The linked invoice has no outstanding balance"));
        }

        String now = Instant.now().toString();
        double apply = BillingSupportService.round2(Math.min(amt, balance));
        Payment p = new Payment();
        p.setId(UUID.randomUUID().toString());
        p.setUserId(userId);
        p.setReceiptNumber(billingSupport.nextDocumentNumber(userId, "RECEIPT", null));
        p.setCustomerId(inv.getCustomerId());
        p.setCustomerName(inv.getCustomerName());
        p.setPaymentType("RECEIPT");
        p.setPaymentMode("CASH");
        p.setReferenceNo("COD-" + s.getTrackingNumber());
        p.setAmount(BillingSupportService.round2(amt));
        p.setAllocatedAmount(apply);
        p.setUnallocatedAmount(BillingSupportService.round2(amt - apply));
        p.setPaymentDate(java.time.LocalDate.now().toString());
        p.setStatus("COMPLETED");
        p.setNotes("COD reconciled for " + s.getTrackingNumber());
        p.setCreatedAt(now);
        paymentRepo.save(p);

        PaymentAllocation alloc = new PaymentAllocation();
        alloc.setId(UUID.randomUUID().toString());
        alloc.setUserId(userId);
        alloc.setPaymentId(p.getId());
        alloc.setInvoiceId(inv.getId());
        alloc.setInvoiceNumber(inv.getInvoiceNumber());
        alloc.setAmount(apply);
        alloc.setCreatedAt(now);
        allocRepo.save(alloc);

        inv.setPaidAmount(BillingSupportService.round2((inv.getPaidAmount() != null ? inv.getPaidAmount() : 0.0) + apply));
        inv.setBalanceDue(BillingSupportService.round2(Math.max(0.0, inv.getTotalAmount() - inv.getPaidAmount())));
        inv.setStatus(inv.getBalanceDue() <= 0.01 ? "PAID" : "PARTIAL");
        inv.setUpdatedAt(now);
        invoiceRepo.save(inv);

        s.setCodReconciled(true);
        s.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(shipmentRepo.save(s));
    }

    // ----------------------------------------------------------
    // DELIVERY EXCEPTIONS & 3PL COURIER ADAPTER
    // ----------------------------------------------------------
    @GetMapping("/exceptions")
    public List<Map<String, Object>> listExceptions(@RequestHeader("X-User-Id") String userId) {
        return jdbc.queryForList("SELECT * FROM delivery_exceptions WHERE user_id = ? ORDER BY reported_at DESC", userId);
    }

    @PostMapping("/exceptions")
    @Transactional
    public ResponseEntity<?> reportException(@RequestHeader("X-User-Id") String userId, @RequestBody Map<String, String> body) {
        String shipmentId = body.get("shipment_id");
        Shipment s = shipmentRepo.findByIdAndUserId(shipmentId, userId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found"));
        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        jdbc.update(
                """
                INSERT INTO delivery_exceptions (id, user_id, shipment_id, tracking_number, reason_code, severity, description, status, reported_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)
                """,
                id, userId, s.getId(), s.getTrackingNumber(),
                body.getOrDefault("reason_code", "ADDRESS_ISSUE").toUpperCase(),
                body.getOrDefault("severity", "HIGH").toUpperCase(),
                body.getOrDefault("description", "Delivery delay or exception reported"),
                now
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(jdbc.queryForMap("SELECT * FROM delivery_exceptions WHERE id = ?", id));
    }

    @PatchMapping("/exceptions/{id}/resolve")
    public Map<String, Object> resolveException(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestBody Map<String, String> body
    ) {
        jdbc.update(
                "UPDATE delivery_exceptions SET status = 'RESOLVED', resolution_notes = ?, resolved_at = ? WHERE id = ? AND user_id = ?",
                body.getOrDefault("resolution_notes", "Resolved by dispatch desk"), Instant.now().toString(), id, userId
        );
        return jdbc.queryForMap("SELECT * FROM delivery_exceptions WHERE id = ?", id);
    }

    @PostMapping("/shipments/{id}/dispatch-3pl")
    public ResponseEntity<?> dispatch3pl(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId
    ) {
        if (shipmentRepo.findByIdAndUserId(id, userId).isEmpty()) return ResponseEntity.notFound().build();
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(Map.of("error", "Third-party dispatch requires a verified courier connection"));
    }

    private double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        double r = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
