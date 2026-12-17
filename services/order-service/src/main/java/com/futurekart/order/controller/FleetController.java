package com.futurekart.order.controller;

import com.futurekart.order.entity.Driver;
import com.futurekart.order.entity.Vehicle;
import com.futurekart.order.repository.DriverRepository;
import com.futurekart.order.repository.ShipmentRepository;
import com.futurekart.order.repository.VehicleRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api")
public class FleetController {

    public record DriverRequest(
            @NotBlank(message = "Driver name is required") @Size(max = 150) String name,
            @NotBlank(message = "Phone is required") @Size(max = 40) String phone,
            @Size(max = 255) String email,
            @Size(max = 80) String emergency_contact,
            @NotBlank(message = "Licence number is required") @Size(max = 60) String license_number,
            @Size(max = 40) String license_type,
            String license_expiry,
            String availability_status,
            String notes
    ) {}

    public record VehicleRequest(
            @NotBlank(message = "Registration number is required") @Size(max = 40) String registration_number,
            @Size(max = 120) String make_model,
            @Size(max = 32) String vehicle_type,
            @DecimalMin("0.0") Double capacity_kg,
            @DecimalMin("0.0") Double capacity_volume_cbm,
            String insurance_expiry,
            String fitness_expiry,
            String permit_expiry,
            String availability_status,
            String notes
    ) {}

    private final DriverRepository driverRepo;
    private final VehicleRepository vehicleRepo;
    private final ShipmentRepository shipmentRepo;

    public FleetController(DriverRepository driverRepo, VehicleRepository vehicleRepo, ShipmentRepository shipmentRepo) {
        this.driverRepo = driverRepo;
        this.vehicleRepo = vehicleRepo;
        this.shipmentRepo = shipmentRepo;
    }

    @GetMapping("/drivers")
    public List<Map<String, Object>> listDrivers(@RequestHeader("X-User-Id") String userId) {
        String soon = LocalDate.now().plusDays(30).toString();
        return driverRepo.findByUserIdOrderByNameAsc(userId).stream().map(d -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", d.getId());
            m.put("name", d.getName());
            m.put("account_id", d.getAccountId());
            m.put("assigned_vehicle_id", d.getAssignedVehicleId());
            m.put("phone", d.getPhone());
            m.put("email", d.getEmail());
            m.put("emergency_contact", d.getEmergencyContact());
            m.put("license_number", d.getLicenseNumber());
            m.put("license_type", d.getLicenseType());
            m.put("license_expiry", d.getLicenseExpiry());
            m.put("license_expiring_soon", d.getLicenseExpiry() != null && !d.getLicenseExpiry().isBlank() && d.getLicenseExpiry().compareTo(soon) <= 0);
            m.put("availability_status", d.getAvailabilityStatus());
            m.put("notes", d.getNotes());
            m.put("assignment_count", shipmentRepo.findByDriverIdAndUserIdOrderByCreatedAtDesc(d.getId(), userId).size());
            m.put("created_at", d.getCreatedAt());
            return m;
        }).toList();
    }

    @PostMapping("/drivers")
    @Transactional
    public ResponseEntity<?> createDriver(@RequestHeader("X-User-Id") String userId, @Valid @RequestBody DriverRequest body) {
        String now = Instant.now().toString();
        Driver d = new Driver();
        d.setId(UUID.randomUUID().toString());
        d.setUserId(userId);
        applyDriver(d, body);
        d.setCreatedAt(now);
        d.setUpdatedAt(now);
        return ResponseEntity.status(HttpStatus.CREATED).body(driverRepo.save(d));
    }

    @PutMapping("/drivers/{id}")
    @Transactional
    public ResponseEntity<?> updateDriver(
            @PathVariable String id, @RequestHeader("X-User-Id") String userId, @Valid @RequestBody DriverRequest body
    ) {
        Driver d = driverRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Driver not found"));
        applyDriver(d, body);
        d.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(driverRepo.save(d));
    }

    @PatchMapping("/drivers/{id}/status")
    @Transactional
    public ResponseEntity<?> updateDriverStatus(
            @PathVariable String id, @RequestHeader("X-User-Id") String userId, @RequestBody Map<String, String> body
    ) {
        Driver d = driverRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Driver not found"));
        d.setAvailabilityStatus(String.valueOf(body.getOrDefault("availability_status", "AVAILABLE")).toUpperCase());
        d.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(driverRepo.save(d));
    }

    @GetMapping("/drivers/{id}/history")
    public ResponseEntity<?> driverHistory(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        Driver d = driverRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Driver not found"));
        return ResponseEntity.ok(Map.of(
                "driver", d,
                "assignments", shipmentRepo.findByDriverIdAndUserIdOrderByCreatedAtDesc(id, userId)
        ));
    }

    @GetMapping("/vehicles")
    public List<Map<String, Object>> listVehicles(@RequestHeader("X-User-Id") String userId) {
        String soon = LocalDate.now().plusDays(30).toString();
        return vehicleRepo.findByUserIdOrderByRegistrationNumberAsc(userId).stream().map(v -> {
            List<String> alerts = new ArrayList<>();
            if (isExpiring(v.getInsuranceExpiry(), soon)) alerts.add("Insurance");
            if (isExpiring(v.getFitnessExpiry(), soon)) alerts.add("Fitness");
            if (isExpiring(v.getPermitExpiry(), soon)) alerts.add("Permit");

            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", v.getId());
            m.put("registration_number", v.getRegistrationNumber());
            m.put("make_model", v.getMakeModel());
            m.put("vehicle_type", v.getVehicleType());
            m.put("capacity_kg", v.getCapacityKg());
            m.put("capacity_volume_cbm", v.getCapacityVolumeCbm());
            m.put("insurance_expiry", v.getInsuranceExpiry());
            m.put("fitness_expiry", v.getFitnessExpiry());
            m.put("permit_expiry", v.getPermitExpiry());
            m.put("expiring_documents", alerts);
            m.put("availability_status", v.getAvailabilityStatus());
            m.put("notes", v.getNotes());
            m.put("assignment_count", shipmentRepo.findByVehicleIdAndUserIdOrderByCreatedAtDesc(v.getId(), userId).size());
            m.put("created_at", v.getCreatedAt());
            return m;
        }).toList();
    }

    @PostMapping("/vehicles")
    @Transactional
    public ResponseEntity<?> createVehicle(@RequestHeader("X-User-Id") String userId, @Valid @RequestBody VehicleRequest body) {
        try {
            String now = Instant.now().toString();
            Vehicle v = new Vehicle();
            v.setId(UUID.randomUUID().toString());
            v.setUserId(userId);
            applyVehicle(v, body);
            v.setCreatedAt(now);
            v.setUpdatedAt(now);
            return ResponseEntity.status(HttpStatus.CREATED).body(vehicleRepo.save(v));
        } catch (DataIntegrityViolationException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Vehicle registration number already exists"));
        }
    }

    @PutMapping("/vehicles/{id}")
    @Transactional
    public ResponseEntity<?> updateVehicle(
            @PathVariable String id, @RequestHeader("X-User-Id") String userId, @Valid @RequestBody VehicleRequest body
    ) {
        Vehicle v = vehicleRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Vehicle not found"));
        applyVehicle(v, body);
        v.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(vehicleRepo.save(v));
    }

    @PatchMapping("/vehicles/{id}/status")
    @Transactional
    public ResponseEntity<?> updateVehicleStatus(
            @PathVariable String id, @RequestHeader("X-User-Id") String userId, @RequestBody Map<String, String> body
    ) {
        Vehicle v = vehicleRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Vehicle not found"));
        v.setAvailabilityStatus(String.valueOf(body.getOrDefault("availability_status", "AVAILABLE")).toUpperCase());
        v.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(vehicleRepo.save(v));
    }

    @GetMapping("/vehicles/{id}/history")
    public ResponseEntity<?> vehicleHistory(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        Vehicle v = vehicleRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Vehicle not found"));
        return ResponseEntity.ok(Map.of(
                "vehicle", v,
                "assignments", shipmentRepo.findByVehicleIdAndUserIdOrderByCreatedAtDesc(id, userId)
        ));
    }

    private void applyDriver(Driver d, DriverRequest body) {
        d.setName(body.name().trim());
        d.setPhone(body.phone().trim());
        d.setEmail(body.email());
        d.setEmergencyContact(body.emergency_contact());
        d.setLicenseNumber(body.license_number().trim().toUpperCase());
        d.setLicenseType(body.license_type() != null && !body.license_type().isBlank() ? body.license_type().trim().toUpperCase() : "LMV");
        d.setLicenseExpiry(body.license_expiry());
        if (body.availability_status() != null && !body.availability_status().isBlank()) {
            d.setAvailabilityStatus(body.availability_status().trim().toUpperCase());
        }
        d.setNotes(body.notes());
    }

    private void applyVehicle(Vehicle v, VehicleRequest body) {
        v.setRegistrationNumber(body.registration_number().trim().toUpperCase());
        v.setMakeModel(body.make_model());
        v.setVehicleType(body.vehicle_type() != null && !body.vehicle_type().isBlank() ? body.vehicle_type().trim().toUpperCase() : "VAN");
        v.setCapacityKg(body.capacity_kg() != null ? body.capacity_kg() : 500.0);
        v.setCapacityVolumeCbm(body.capacity_volume_cbm() != null ? body.capacity_volume_cbm() : 5.0);
        v.setInsuranceExpiry(body.insurance_expiry());
        v.setFitnessExpiry(body.fitness_expiry());
        v.setPermitExpiry(body.permit_expiry());
        if (body.availability_status() != null && !body.availability_status().isBlank()) {
            v.setAvailabilityStatus(body.availability_status().trim().toUpperCase());
        }
        v.setNotes(body.notes());
    }

    private boolean isExpiring(String dateStr, String soonCutoff) {
        return dateStr != null && !dateStr.isBlank() && dateStr.compareTo(soonCutoff) <= 0;
    }
}
