package com.futurekart.inventory.controller;

import com.futurekart.inventory.entity.Customer;
import com.futurekart.inventory.entity.CustomerTransaction;
import com.futurekart.inventory.repository.CustomerRepository;
import com.futurekart.inventory.repository.CustomerTransactionRepository;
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
@RequestMapping("/api/customers")
public class CustomerController {

    public record CustomerRequest(
            @NotBlank(message = "Customer name is required") @Size(max = 200) String name,
            @Pattern(regexp = "individual|business", message = "Type must be individual or business") String customer_type,
            @Size(max = 200) String company_name,
            @Email(message = "Invalid email format") @Size(max = 255) String email,
            @Size(max = 40) String phone,
            @Size(max = 40) String alternate_phone,
            @Pattern(regexp = "^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$", message = "Invalid GSTIN format") String gstin,
            @Pattern(regexp = "^$|^[A-Z]{5}[0-9]{4}[A-Z]{1}$", message = "Invalid PAN format") String pan,
            @Size(max = 40) String tax_treatment,
            @Size(max = 40) String state_code,
            @Size(max = 1000) String billing_address,
            @Size(max = 1000) String shipping_address,
            @DecimalMin(value = "0.0", message = "Credit limit cannot be negative") Double credit_limit,
            @DecimalMin(value = "0.0", message = "Opening balance cannot be negative") Double opening_balance,
            @Size(max = 1000) String notes
    ) {}

    public record CustomerTxRequest(
            @NotBlank(message = "Transaction type is required")
            @Pattern(regexp = "INVOICE|ORDER|PAYMENT|REFUND|ADJUSTMENT", message = "Invalid transaction type") String tx_type,
            @NotNull(message = "Amount is required") @DecimalMin(value = "0.01", message = "Amount must be greater than 0") Double amount,
            @Size(max = 80) String reference_no,
            String order_id,
            @Size(max = 40) String payment_mode,
            @Size(max = 500) String notes,
            String tx_date
    ) {}

    private final CustomerRepository customerRepo;
    private final CustomerTransactionRepository txRepo;

    public CustomerController(CustomerRepository customerRepo, CustomerTransactionRepository txRepo) {
        this.customerRepo = customerRepo;
        this.txRepo = txRepo;
    }

    @GetMapping
    public ResponseEntity<?> list(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @RequestParam(value = "search", required = false) String search,
            @RequestParam(value = "type", required = false) String type,
            @RequestParam(value = "archived", required = false, defaultValue = "false") boolean archived
    ) {
        if (!RbacGuard.hasPermission(role, perms, "customers:view")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing customers:view permission"));
        }

        String q = search != null ? search.trim().toLowerCase() : "";
        List<Customer> filtered = customerRepo.findByUserIdOrderByNameAsc(userId).stream()
                .filter(c -> c.isArchived() == archived)
                .filter(c -> type == null || type.isBlank() || "all".equalsIgnoreCase(type) || type.equalsIgnoreCase(c.getCustomerType()))
                .filter(c -> q.isEmpty()
                        || containsIgnoreCase(c.getName(), q)
                        || containsIgnoreCase(c.getCompanyName(), q)
                        || containsIgnoreCase(c.getEmail(), q)
                        || containsIgnoreCase(c.getPhone(), q)
                        || containsIgnoreCase(c.getGstin(), q))
                .toList();

        return ResponseEntity.ok(filtered);
    }

    @GetMapping("/check-duplicate")
    public ResponseEntity<?> checkDuplicate(
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "email", required = false) String email,
            @RequestParam(value = "phone", required = false) String phone,
            @RequestParam(value = "gstin", required = false) String gstin,
            @RequestParam(value = "excludeId", required = false) String excludeId
    ) {
        List<Customer> matches = findDuplicates(userId, email, phone, gstin, excludeId);
        return ResponseEntity.ok(Map.of("duplicate", !matches.isEmpty(), "matches", matches));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getOne(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms
    ) {
        if (!RbacGuard.hasPermission(role, perms, "customers:view")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing customers:view permission"));
        }

        Optional<Customer> opt = customerRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Customer not found"));

        Customer c = opt.get();
        List<Map<String, Object>> ledger = buildLedger(c, txRepo.findByCustomerIdAndUserIdOrderByTxDateAscCreatedAtAsc(id, userId));
        return ResponseEntity.ok(Map.of(
                "customer", c,
                "transactions", ledger,
                "credit_available", Math.max(0.0, round2((c.getCreditLimit() != null ? c.getCreditLimit() : 0.0) - (c.getOutstandingBalance() != null ? c.getOutstandingBalance() : 0.0)))
        ));
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> create(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody CustomerRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "customers:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing customers:edit permission"));
        }

        List<Customer> dupes = findDuplicates(userId, body.email(), body.phone(), body.gstin(), null);
        if (!dupes.isEmpty()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "error", "Potential duplicate customer found with matching email, phone, or GSTIN (" + dupes.get(0).getName() + ")"
            ));
        }

        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        double opening = round2(body.opening_balance() != null ? body.opening_balance() : 0.0);

        Customer c = new Customer();
        c.setId(id);
        c.setUserId(userId);
        applyFields(c, body);
        c.setOpeningBalance(opening);
        c.setOutstandingBalance(opening);
        c.setArchived(false);
        c.setCreatedAt(now);
        c.setUpdatedAt(now);
        customerRepo.save(c);

        if (opening > 0) {
            CustomerTransaction tx = new CustomerTransaction();
            tx.setId(UUID.randomUUID().toString());
            tx.setUserId(userId);
            tx.setCustomerId(id);
            tx.setTxType("OPENING");
            tx.setReferenceNo("OPENING-BAL");
            tx.setDebitAmount(opening);
            tx.setCreditAmount(0.0);
            tx.setNotes("Opening receivable balance");
            tx.setTxDate(now);
            tx.setCreatedAt(now);
            txRepo.save(tx);
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(c);
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<?> update(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody CustomerRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "customers:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing customers:edit permission"));
        }

        Optional<Customer> opt = customerRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Customer not found"));

        List<Customer> dupes = findDuplicates(userId, body.email(), body.phone(), body.gstin(), id);
        if (!dupes.isEmpty()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "error", "Duplicate customer found with matching email, phone, or GSTIN (" + dupes.get(0).getName() + ")"
            ));
        }

        Customer c = opt.get();
        applyFields(c, body);
        c.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(customerRepo.save(c));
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
        if (!RbacGuard.hasPermission(role, perms, "customers:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing customers:edit permission"));
        }

        Optional<Customer> opt = customerRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Customer not found"));

        Customer c = opt.get();
        c.setArchived(Boolean.TRUE.equals(body.get("is_archived")));
        c.setUpdatedAt(Instant.now().toString());
        return ResponseEntity.ok(customerRepo.save(c));
    }

    @PostMapping("/{id}/transactions")
    @Transactional
    public ResponseEntity<?> addTransaction(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody CustomerTxRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "customers:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing customers:edit permission"));
        }

        Optional<Customer> opt = customerRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Customer not found"));

        Customer c = opt.get();
        String now = Instant.now().toString();
        double amt = round2(body.amount());
        boolean isDebit = "INVOICE".equals(body.tx_type()) || "ORDER".equals(body.tx_type()) || "ADJUSTMENT".equals(body.tx_type());

        CustomerTransaction tx = new CustomerTransaction();
        tx.setId(UUID.randomUUID().toString());
        tx.setUserId(userId);
        tx.setCustomerId(id);
        tx.setTxType(body.tx_type());
        tx.setReferenceNo(trimOrNull(body.reference_no()));
        tx.setOrderId(trimOrNull(body.order_id()));
        tx.setDebitAmount(isDebit ? amt : 0.0);
        tx.setCreditAmount(isDebit ? 0.0 : amt);
        tx.setPaymentMode(trimOrNull(body.payment_mode()));
        tx.setNotes(trimOrNull(body.notes()));
        tx.setTxDate(body.tx_date() != null && !body.tx_date().isBlank() ? body.tx_date() : now);
        tx.setCreatedAt(now);
        txRepo.save(tx);

        double updatedOutstanding = round2((c.getOutstandingBalance() != null ? c.getOutstandingBalance() : 0.0)
                + tx.getDebitAmount() - tx.getCreditAmount());
        c.setOutstandingBalance(updatedOutstanding);
        c.setUpdatedAt(now);
        customerRepo.save(c);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("transaction", tx, "customer", c));
    }

    private void applyFields(Customer c, CustomerRequest body) {
        c.setName(body.name().trim());
        c.setCustomerType(body.customer_type() != null && !body.customer_type().isBlank() ? body.customer_type() : "individual");
        c.setCompanyName(trimOrNull(body.company_name()));
        c.setEmail(body.email() != null && !body.email().isBlank() ? body.email().trim().toLowerCase() : null);
        c.setPhone(trimOrNull(body.phone()));
        c.setAlternatePhone(trimOrNull(body.alternate_phone()));
        c.setGstin(body.gstin() != null && !body.gstin().isBlank() ? body.gstin().trim().toUpperCase() : null);
        c.setPan(body.pan() != null && !body.pan().isBlank() ? body.pan().trim().toUpperCase() : null);
        c.setTaxTreatment(body.tax_treatment() != null && !body.tax_treatment().isBlank() ? body.tax_treatment() : "unregistered");
        c.setStateCode(trimOrNull(body.state_code()));
        c.setBillingAddress(trimOrNull(body.billing_address()));
        c.setShippingAddress(trimOrNull(body.shipping_address()));
        c.setCreditLimit(round2(body.credit_limit() != null ? body.credit_limit() : 0.0));
        c.setNotes(trimOrNull(body.notes()));
    }

    private List<Customer> findDuplicates(String userId, String email, String phone, String gstin, String excludeId) {
        Map<String, Customer> hits = new LinkedHashMap<>();
        if (email != null && !email.isBlank()) {
            customerRepo.findByUserIdAndEmailIgnoreCase(userId, email.trim()).ifPresent(c -> hits.put(c.getId(), c));
        }
        if (phone != null && !phone.isBlank()) {
            customerRepo.findByUserIdAndPhone(userId, phone.trim()).ifPresent(c -> hits.put(c.getId(), c));
        }
        if (gstin != null && !gstin.isBlank()) {
            customerRepo.findByUserIdAndGstinIgnoreCase(userId, gstin.trim()).ifPresent(c -> hits.put(c.getId(), c));
        }
        if (excludeId != null && !excludeId.isBlank()) {
            hits.remove(excludeId);
        }
        return new ArrayList<>(hits.values());
    }

    private List<Map<String, Object>> buildLedger(Customer c, List<CustomerTransaction> txs) {
        double running = 0.0;
        List<Map<String, Object>> rows = new ArrayList<>();
        for (CustomerTransaction tx : txs) {
            running = round2(running + tx.getDebitAmount() - tx.getCreditAmount());
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", tx.getId());
            row.put("tx_type", tx.getTxType());
            row.put("reference_no", tx.getReferenceNo());
            row.put("debit_amount", tx.getDebitAmount());
            row.put("credit_amount", tx.getCreditAmount());
            row.put("running_balance", running);
            row.put("payment_mode", tx.getPaymentMode());
            row.put("notes", tx.getNotes());
            row.put("tx_date", tx.getTxDate());
            rows.add(row);
        }
        return rows;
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
