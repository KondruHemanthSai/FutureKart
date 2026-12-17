package com.futurekart.inventory.controller;

import com.futurekart.inventory.entity.Supplier;
import com.futurekart.inventory.entity.SupplierTransaction;
import com.futurekart.inventory.repository.SupplierRepository;
import com.futurekart.inventory.repository.SupplierTransactionRepository;
import com.futurekart.inventory.security.RbacGuard;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/suppliers")
public class SupplierController {

    public record SupplierRequest(
            @NotBlank(message = "Supplier name is required") @Size(max = 200) String name,
            @Size(max = 150) String contact_person,
            @Email(message = "Invalid email format") @Size(max = 255) String email,
            @Size(max = 40) String phone,
            @Pattern(regexp = "^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$", message = "Invalid GSTIN format") String gstin,
            @Pattern(regexp = "^$|^[A-Z]{5}[0-9]{4}[A-Z]{1}$", message = "Invalid PAN format") String pan,
            @Size(max = 100) String payment_terms,
            @Size(max = 1000) String address,
            @DecimalMin(value = "0.0", message = "Opening balance cannot be negative") Double opening_balance,
            @Size(max = 1000) String notes
    ) {}

    public record SupplierTxRequest(
            @NotBlank(message = "Transaction type is required")
            @Pattern(regexp = "PURCHASE|PAYMENT|RETURN|ADJUSTMENT", message = "Type must be PURCHASE, PAYMENT, RETURN, or ADJUSTMENT") String tx_type,
            @NotNull(message = "Amount is required") @DecimalMin(value = "0.01", message = "Amount must be greater than 0") Double amount,
            @Size(max = 80) String reference_no,
            @Size(max = 40) String payment_mode,
            @Size(max = 500) String notes,
            String tx_date
    ) {}

    private final SupplierRepository supplierRepo;
    private final SupplierTransactionRepository txRepo;

    public SupplierController(SupplierRepository supplierRepo, SupplierTransactionRepository txRepo) {
        this.supplierRepo = supplierRepo;
        this.txRepo = txRepo;
    }

    @GetMapping
    public ResponseEntity<?> list(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @RequestParam(value = "search", required = false) String search,
            @RequestParam(value = "archived", required = false, defaultValue = "false") boolean archived
    ) {
        if (!RbacGuard.hasPermission(role, perms, "suppliers:view")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing suppliers:view permission"));
        }

        String q = search != null ? search.trim().toLowerCase() : "";
        List<Supplier> filtered = supplierRepo.findByUserIdOrderByNameAsc(userId).stream()
                .filter(s -> s.isArchived() == archived)
                .filter(s -> q.isEmpty()
                        || containsIgnoreCase(s.getName(), q)
                        || containsIgnoreCase(s.getContactPerson(), q)
                        || containsIgnoreCase(s.getEmail(), q)
                        || containsIgnoreCase(s.getPhone(), q)
                        || containsIgnoreCase(s.getGstin(), q))
                .toList();

        return ResponseEntity.ok(filtered);
    }

    @GetMapping("/{id}/ledger")
    public ResponseEntity<?> getLedger(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms
    ) {
        if (!RbacGuard.hasPermission(role, perms, "suppliers:view")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing suppliers:view permission"));
        }

        Optional<Supplier> opt = supplierRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Supplier not found"));

        List<SupplierTransaction> txs = txRepo.findBySupplierIdAndUserIdOrderByTxDateAscCreatedAtAsc(id, userId);
        double totalPurchased = 0.0;
        double totalPaid = 0.0;
        double running = 0.0;
        List<Map<String, Object>> ledger = new ArrayList<>();

        for (SupplierTransaction tx : txs) {
            if ("PURCHASE".equals(tx.getTxType()) || "ADJUSTMENT".equals(tx.getTxType())) {
                totalPurchased += tx.getCreditAmount();
            }
            if ("PAYMENT".equals(tx.getTxType()) || "RETURN".equals(tx.getTxType())) {
                totalPaid += tx.getDebitAmount();
            }
            running = round2(running + tx.getCreditAmount() - tx.getDebitAmount());
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", tx.getId());
            row.put("tx_type", tx.getTxType());
            row.put("reference_no", tx.getReferenceNo());
            row.put("credit_amount", tx.getCreditAmount());
            row.put("debit_amount", tx.getDebitAmount());
            row.put("running_balance", running);
            row.put("payment_mode", tx.getPaymentMode());
            row.put("notes", tx.getNotes());
            row.put("tx_date", tx.getTxDate());
            ledger.add(row);
        }

        return ResponseEntity.ok(Map.of(
                "supplier", opt.get(),
                "summary", Map.of(
                        "total_purchased", round2(totalPurchased),
                        "total_paid", round2(totalPaid),
                        "closing_balance", round2(opt.get().getOutstandingBalance() != null ? opt.get().getOutstandingBalance() : 0.0)
                ),
                "purchases", ledger.stream().filter(r -> "PURCHASE".equals(r.get("tx_type"))).toList(),
                "payments", ledger.stream().filter(r -> "PAYMENT".equals(r.get("tx_type"))).toList(),
                "ledger", ledger
        ));
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> create(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody SupplierRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "suppliers:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing suppliers:edit permission"));
        }

        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        double opening = round2(body.opening_balance() != null ? body.opening_balance() : 0.0);

        Supplier s = new Supplier();
        s.setId(id);
        s.setUserId(userId);
        applyFields(s, body);
        s.setOpeningBalance(opening);
        s.setOutstandingBalance(opening);
        s.setArchived(false);
        s.setCreatedAt(now);
        s.setUpdatedAt(now);
        supplierRepo.save(s);

        if (opening > 0) {
            SupplierTransaction tx = new SupplierTransaction();
            tx.setId(UUID.randomUUID().toString());
            tx.setUserId(userId);
            tx.setSupplierId(id);
            tx.setTxType("OPENING");
            tx.setReferenceNo("OPENING-BAL");
            tx.setCreditAmount(opening);
            tx.setDebitAmount(0.0);
            tx.setNotes("Opening supplier payable balance");
            tx.setTxDate(now);
            tx.setCreatedAt(now);
            txRepo.save(tx);
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(s);
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<?> update(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody SupplierRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "suppliers:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing suppliers:edit permission"));
        }
        Optional<Supplier> opt = supplierRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Supplier not found"));

        Supplier s = opt.get();
        applyFields(s, body);
        s.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(supplierRepo.save(s));
    }

    @PatchMapping("/{id}/archive")
    @Transactional
    public ResponseEntity<?> archive(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @RequestBody Map<String, Boolean> body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "suppliers:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing suppliers:edit permission"));
        }
        Optional<Supplier> opt = supplierRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Supplier not found"));

        Supplier s = opt.get();
        s.setArchived(Boolean.TRUE.equals(body.get("is_archived")));
        s.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(supplierRepo.save(s));
    }

    @PostMapping("/{id}/transactions")
    @Transactional
    public ResponseEntity<?> addTransaction(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody SupplierTxRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "suppliers:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing suppliers:edit permission"));
        }
        Optional<Supplier> opt = supplierRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Supplier not found"));

        Supplier s = opt.get();
        String now = Instant.now().toString();
        double amt = round2(body.amount());
        boolean increasesPayable = "PURCHASE".equals(body.tx_type()) || "ADJUSTMENT".equals(body.tx_type());

        SupplierTransaction tx = new SupplierTransaction();
        tx.setId(UUID.randomUUID().toString());
        tx.setUserId(userId);
        tx.setSupplierId(id);
        tx.setTxType(body.tx_type());
        tx.setReferenceNo(trimOrNull(body.reference_no()));
        tx.setCreditAmount(increasesPayable ? amt : 0.0);
        tx.setDebitAmount(increasesPayable ? 0.0 : amt);
        tx.setPaymentMode(trimOrNull(body.payment_mode()));
        tx.setNotes(trimOrNull(body.notes()));
        tx.setTxDate(body.tx_date() != null && !body.tx_date().isBlank() ? body.tx_date() : now);
        tx.setCreatedAt(now);
        txRepo.save(tx);

        double updatedOutstanding = round2((s.getOutstandingBalance() != null ? s.getOutstandingBalance() : 0.0)
                + tx.getCreditAmount() - tx.getDebitAmount());
        s.setOutstandingBalance(updatedOutstanding);
        s.setUpdatedAt(now);
        supplierRepo.save(s);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("transaction", tx, "supplier", s));
    }

    private void applyFields(Supplier s, SupplierRequest body) {
        s.setName(body.name().trim());
        s.setContactPerson(trimOrNull(body.contact_person()));
        s.setEmail(body.email() != null && !body.email().isBlank() ? body.email().trim().toLowerCase() : null);
        s.setPhone(trimOrNull(body.phone()));
        s.setGstin(body.gstin() != null && !body.gstin().isBlank() ? body.gstin().trim().toUpperCase() : null);
        s.setPan(body.pan() != null && !body.pan().isBlank() ? body.pan().trim().toUpperCase() : null);
        s.setPaymentTerms(body.payment_terms() != null && !body.payment_terms().isBlank() ? body.payment_terms().trim() : "Net 30");
        s.setAddress(trimOrNull(body.address()));
        s.setNotes(trimOrNull(body.notes()));
    }

    private boolean containsIgnoreCase(String value, String q) {
        return value != null && value.toLowerCase().contains(q);
    }

    private String trimOrNull(String v) {
        return (v != null && !v.isBlank()) ? v.trim() : null;
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
