package com.futurekart.order.controller;

import com.futurekart.order.entity.Invoice;
import com.futurekart.order.entity.Payment;
import com.futurekart.order.entity.PaymentAllocation;
import com.futurekart.order.repository.InvoiceRepository;
import com.futurekart.order.repository.PaymentAllocationRepository;
import com.futurekart.order.repository.PaymentRepository;
import com.futurekart.order.service.BillingSupportService;
import com.futurekart.order.service.GstCalculationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    public record AllocationInput(
            @NotBlank String invoice_id,
            @NotNull @DecimalMin("0.01") Double amount
    ) {}

    public record CreatePaymentRequest(
            String customer_id,
            String customer_name,
            @Pattern(regexp = "RECEIPT|ADVANCE|REFUND", message = "payment_type must be RECEIPT, ADVANCE, or REFUND") String payment_type,
            @NotBlank @Pattern(regexp = "CASH|UPI|BANK_TRANSFER|CARD|CHEQUE", message = "Invalid payment mode") String payment_mode,
            @NotNull @DecimalMin("0.01") Double amount,
            String reference_no,
            String payment_date,
            String notes,
            @Valid List<AllocationInput> allocations
    ) {}

    private final PaymentRepository paymentRepo;
    private final PaymentAllocationRepository allocRepo;
    private final InvoiceRepository invoiceRepo;
    private final BillingSupportService billingSupport;
    private final GstCalculationService gstCalc;

    public PaymentController(
            PaymentRepository paymentRepo,
            PaymentAllocationRepository allocRepo,
            InvoiceRepository invoiceRepo,
            BillingSupportService billingSupport,
            GstCalculationService gstCalc
    ) {
        this.paymentRepo = paymentRepo;
        this.allocRepo = allocRepo;
        this.invoiceRepo = invoiceRepo;
        this.billingSupport = billingSupport;
        this.gstCalc = gstCalc;
    }

    @GetMapping
    public Map<String, Object> list(@RequestHeader("X-User-Id") String userId) {
        List<Payment> payments = paymentRepo.findByUserIdOrderByCreatedAtDesc(userId);
        List<String> payIds = payments.stream().map(Payment::getId).toList();
        Map<String, List<PaymentAllocation>> allocByPay = payIds.isEmpty() ? Map.of()
                : allocRepo.findByPaymentIdIn(payIds).stream().collect(Collectors.groupingBy(PaymentAllocation::getPaymentId));

        List<Map<String, Object>> paymentDtos = payments.stream().map(p -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.getId());
            m.put("receipt_number", p.getReceiptNumber());
            m.put("payment_type", p.getPaymentType());
            m.put("customer_id", p.getCustomerId());
            m.put("customer_name", p.getCustomerName());
            m.put("payment_mode", p.getPaymentMode());
            m.put("amount", p.getAmount());
            m.put("allocated_amount", p.getAllocatedAmount());
            m.put("unallocated_amount", p.getUnallocatedAmount());
            m.put("reference_no", p.getReferenceNo());
            m.put("payment_date", p.getPaymentDate());
            m.put("notes", p.getNotes());
            m.put("status", p.getStatus());
            m.put("created_at", p.getCreatedAt());
            m.put("allocations", allocByPay.getOrDefault(p.getId(), List.of()));
            return m;
        }).toList();

        String today = LocalDate.now().toString();
        List<Invoice> invoices = invoiceRepo.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(i -> ("SALES".equals(i.getDocType()) || "DEBIT_NOTE".equals(i.getDocType()))
                        && !"DRAFT".equals(i.getStatus()) && !"CANCELLED".equals(i.getStatus()))
                .toList();

        double totalReceivable = 0.0;
        double overdueAmount = 0.0;
        for (Invoice inv : invoices) {
            double due = inv.getBalanceDue() != null ? inv.getBalanceDue() : 0.0;
            totalReceivable += due;
            if (due > 0.01 && inv.getDueDate() != null && !inv.getDueDate().isBlank() && inv.getDueDate().compareTo(today) < 0) {
                overdueAmount += due;
            }
        }
        double totalCollected = payments.stream()
                .filter(p -> !"REFUND".equals(p.getPaymentType()) && !"REFUNDED".equals(p.getStatus()))
                .mapToDouble(Payment::getAmount).sum();
        double unallocatedAdvances = payments.stream()
                .filter(p -> !"REFUNDED".equals(p.getStatus()))
                .mapToDouble(Payment::getUnallocatedAmount).sum();

        return Map.of(
                "summary", Map.of(
                        "total_collected", BillingSupportService.round2(totalCollected),
                        "total_receivable", BillingSupportService.round2(totalReceivable),
                        "overdue_amount", BillingSupportService.round2(overdueAmount),
                        "unallocated_advances", BillingSupportService.round2(unallocatedAdvances)
                ),
                "payments", paymentDtos
        );
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> recordPayment(
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody CreatePaymentRequest body
    ) {
        billingSupport.requireOwnedCustomer(userId, body.customer_id());
        String now = Instant.now().toString();
        String pType = body.payment_type() != null && !body.payment_type().isBlank() ? body.payment_type() : "RECEIPT";
        double totalAmt = BillingSupportService.round2(body.amount());

        Payment p = new Payment();
        p.setId(UUID.randomUUID().toString());
        p.setUserId(userId);
        p.setReceiptNumber(billingSupport.nextDocumentNumber(userId, "RECEIPT", null));
        p.setPaymentType(pType);
        p.setCustomerId(body.customer_id() != null && !body.customer_id().isBlank() ? body.customer_id().trim() : null);
        p.setCustomerName(body.customer_name() != null && !body.customer_name().isBlank() ? body.customer_name().trim() : "Walk-in Customer");
        p.setPaymentMode(body.payment_mode());
        p.setAmount(totalAmt);
        p.setReferenceNo(body.reference_no());
        p.setPaymentDate(body.payment_date() != null && !body.payment_date().isBlank() ? body.payment_date() : now.substring(0, 10));
        p.setNotes(body.notes());
        p.setStatus("REFUND".equals(pType) ? "REFUNDED" : "COMPLETED");
        p.setCreatedAt(now);
        p.setAllocatedAmount(0.0);
        p.setUnallocatedAmount(totalAmt);
        paymentRepo.saveAndFlush(p);

        List<PaymentAllocation> savedAllocs = new ArrayList<>();
        double allocated = 0.0;

        if (!"REFUND".equals(pType) && body.allocations() != null && !body.allocations().isEmpty()) {
            allocated = applyAllocations(userId, p, body.allocations(), totalAmt, now, savedAllocs);
        }

        p.setAllocatedAmount(BillingSupportService.round2(allocated));
        p.setUnallocatedAmount(BillingSupportService.round2(Math.max(0.0, totalAmt - allocated)));
        if (allocated == 0.0 && "RECEIPT".equals(pType)) {
            p.setPaymentType("ADVANCE");
        }
        paymentRepo.save(p);

        if ("REFUND".equals(pType)) {
            billingSupport.postCustomerTransaction(userId, p.getCustomerId(), "ADJUSTMENT", totalAmt,
                    p.getReceiptNumber(), p.getPaymentMode(), "Customer refund issued");
        } else {
            billingSupport.postCustomerTransaction(userId, p.getCustomerId(), "PAYMENT", totalAmt,
                    p.getReceiptNumber(), p.getPaymentMode(),
                    body.notes() != null ? body.notes() : "Payment receipt " + p.getReceiptNumber());
        }

        billingSupport.emitNotification(
                userId,
                "PAYMENT_CONFIRMED",
                "IN_APP",
                p.getCustomerName(),
                "Payment Received: " + p.getReceiptNumber(),
                "Recorded " + p.getPaymentMode() + " payment of ₹" + p.getAmount() + " from " + p.getCustomerName(),
                "PAYMENT",
                p.getId()
        );

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("payment", p, "allocations", savedAllocs));
    }

    @PostMapping("/{id}/allocate")
    @Transactional
    public ResponseEntity<?> allocateAdvance(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody List<@Valid AllocationInput> allocations
    ) {
        Payment p = paymentRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Payment not found"));
        if (p.getUnallocatedAmount() <= 0.01 || "REFUNDED".equals(p.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "No unallocated balance remaining on this payment"));
        }

        List<PaymentAllocation> saved = new ArrayList<>();
        double newlyAllocated = applyAllocations(userId, p, allocations, p.getUnallocatedAmount(), Instant.now().toString(), saved);
        p.setAllocatedAmount(BillingSupportService.round2(p.getAllocatedAmount() + newlyAllocated));
        p.setUnallocatedAmount(BillingSupportService.round2(Math.max(0.0, p.getUnallocatedAmount() - newlyAllocated)));
        paymentRepo.save(p);

        return ResponseEntity.ok(Map.of("payment", p, "allocations", saved));
    }

    @PostMapping("/{id}/refund")
    @Transactional
    public ResponseEntity<?> refundPayment(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestBody(required = false) Map<String, String> body
    ) {
        Payment p = paymentRepo.lockByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Payment not found"));
        if ("REFUNDED".equals(p.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Payment is already refunded"));
        }

        String now = Instant.now().toString();
        String reason = body != null && body.get("notes") != null ? body.get("notes") : "Refunded receipt " + p.getReceiptNumber();
        List<PaymentAllocation> allocs = allocRepo.findByPaymentId(id);
        for (PaymentAllocation pa : allocs) {
            invoiceRepo.lockByIdAndUserId(pa.getInvoiceId(), userId).ifPresent(inv -> {
                double newPaid = BillingSupportService.round2(Math.max(0.0, inv.getPaidAmount() - pa.getAmount()));
                inv.setPaidAmount(newPaid);
                inv.setBalanceDue(BillingSupportService.round2(Math.max(0.0, inv.getTotalAmount() - newPaid)));
                inv.setStatus(newPaid <= 0.01 ? "UNPAID" : "PARTIAL");
                inv.setUpdatedAt(now);
                invoiceRepo.save(inv);
                gstCalc.logAudit(userId, inv.getId(), "PAYMENT_REFUNDED", "Reversed ₹" + pa.getAmount() + " (" + reason + ")");
            });
        }

        p.setStatus("REFUNDED");
        paymentRepo.save(p);
        billingSupport.postCustomerTransaction(userId, p.getCustomerId(), "ADJUSTMENT", p.getAmount(),
                p.getReceiptNumber(), p.getPaymentMode(), reason);

        return ResponseEntity.ok(p);
    }

    private double applyAllocations(
            String userId, Payment payment, List<AllocationInput> inputs, double maxAvailable, String now, List<PaymentAllocation> out
    ) {
        double allocatedSum = 0.0;
        for (AllocationInput ai : inputs) {
            if (allocatedSum + ai.amount() > maxAvailable + 0.01) {
                throw new IllegalArgumentException("Allocation total exceeds available payment amount (" + maxAvailable + ")");
            }
            Invoice inv = invoiceRepo.lockByIdAndUserId(ai.invoice_id(), userId)
                    .orElseThrow(() -> new IllegalArgumentException("Invoice not found: " + ai.invoice_id()));
            if (!Set.of("SALES", "DEBIT_NOTE").contains(inv.getDocType())) {
                throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Only sales invoices and debit notes can receive a payment");
            }
            if ("CANCELLED".equals(inv.getStatus()) || "DRAFT".equals(inv.getStatus())) {
                throw new IllegalArgumentException("Cannot allocate payment to " + inv.getStatus() + " invoice");
            }
            double due = inv.getBalanceDue() != null ? inv.getBalanceDue() : 0.0;
            double applyAmt = BillingSupportService.round2(Math.min(ai.amount(), due));
            if (applyAmt <= 0.0) continue;

            inv.setPaidAmount(BillingSupportService.round2(inv.getPaidAmount() + applyAmt));
            inv.setBalanceDue(BillingSupportService.round2(Math.max(0.0, inv.getTotalAmount() - inv.getPaidAmount())));
            inv.setStatus(inv.getBalanceDue() <= 0.01 ? "PAID" : "PARTIAL");
            inv.setLocked(true);
            inv.setUpdatedAt(now);
            invoiceRepo.save(inv);
            gstCalc.logAudit(userId, inv.getId(), "PAYMENT_ALLOCATED",
                    "Received ₹" + applyAmt + " via " + payment.getPaymentMode() + " (" + payment.getReceiptNumber() + ")");

            PaymentAllocation pa = new PaymentAllocation();
            pa.setId(UUID.randomUUID().toString());
            pa.setUserId(userId);
            pa.setPaymentId(payment.getId());
            pa.setInvoiceId(inv.getId());
            pa.setInvoiceNumber(inv.getInvoiceNumber());
            pa.setAmount(applyAmt);
            pa.setCreatedAt(now);
            out.add(allocRepo.save(pa));
            allocatedSum += applyAmt;
        }
        return allocatedSum;
    }
}
