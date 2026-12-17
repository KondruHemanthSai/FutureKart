package com.futurekart.order.controller;

import com.futurekart.order.entity.Invoice;
import com.futurekart.order.entity.InvoiceItem;
import com.futurekart.order.repository.InvoiceAuditLogRepository;
import com.futurekart.order.repository.InvoiceItemRepository;
import com.futurekart.order.repository.InvoiceRepository;
import com.futurekart.order.repository.PaymentAllocationRepository;
import com.futurekart.order.service.BillingSupportService;
import com.futurekart.order.service.GstCalculationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/invoices")
public class InvoiceController {

    public record InvoiceLineRequest(
            String product_id,
            @NotBlank(message = "Product name is required") String product_name,
            String hsn_sac_code,
            @NotNull @Min(1) Integer quantity,
            @NotNull @DecimalMin("0.01") Double unit_price,
            String discount_type,
            Double discount_value,
            Double tax_rate,
            Boolean tax_exempt
    ) {}

    public record InvoiceRequest(
            String doc_type,
            String parent_invoice_id,
            String order_id,
            String quotation_id,
            String customer_id,
            String customer_name,
            String customer_gstin,
            String billing_address,
            String shipping_address,
            String place_of_supply,
            String supply_type,
            String tax_mode,
            Double invoice_discount_amount,
            Double shipping_charges,
            Double additional_charges,
            Boolean auto_round_off,
            String issue_date,
            String due_date,
            String payment_terms,
            String terms_and_conditions,
            String notes,
            Boolean issue_now,
            @NotEmpty(message = "Invoice requires at least one line item") @Valid List<InvoiceLineRequest> items
    ) {}

    private final InvoiceRepository invoiceRepo;
    private final InvoiceItemRepository itemRepo;
    private final InvoiceAuditLogRepository auditRepo;
    private final PaymentAllocationRepository allocRepo;
    private final GstCalculationService gstCalc;
    private final BillingSupportService billingSupport;

    public InvoiceController(
            InvoiceRepository invoiceRepo,
            InvoiceItemRepository itemRepo,
            InvoiceAuditLogRepository auditRepo,
            PaymentAllocationRepository allocRepo,
            GstCalculationService gstCalc,
            BillingSupportService billingSupport
    ) {
        this.invoiceRepo = invoiceRepo;
        this.itemRepo = itemRepo;
        this.auditRepo = auditRepo;
        this.allocRepo = allocRepo;
        this.gstCalc = gstCalc;
        this.billingSupport = billingSupport;
    }

    @GetMapping
    public List<Map<String, Object>> list(
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "docType", required = false) String docType,
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "search", required = false) String search,
            @RequestParam(value = "fromDate", required = false) String fromDate,
            @RequestParam(value = "toDate", required = false) String toDate
    ) {
        String today = LocalDate.now().toString();
        String q = search != null ? search.trim().toLowerCase() : "";

        List<Invoice> all = invoiceRepo.findByUserIdOrderByCreatedAtDesc(userId);
        List<String> ids = all.stream().map(Invoice::getId).toList();
        Map<String, List<InvoiceItem>> itemsByInv = ids.isEmpty() ? Map.of()
                : itemRepo.findByInvoiceIdIn(ids).stream().collect(Collectors.groupingBy(InvoiceItem::getInvoiceId));

        return all.stream()
                .map(inv -> applyOverdueStatus(inv, today))
                .filter(inv -> docType == null || docType.isBlank() || "all".equalsIgnoreCase(docType) || docType.equalsIgnoreCase(inv.getDocType()))
                .filter(inv -> status == null || status.isBlank() || "all".equalsIgnoreCase(status) || status.equalsIgnoreCase(inv.getStatus()))
                .filter(inv -> q.isEmpty()
                        || inv.getInvoiceNumber().toLowerCase().contains(q)
                        || inv.getCustomerName().toLowerCase().contains(q)
                        || (inv.getCustomerGstin() != null && inv.getCustomerGstin().toLowerCase().contains(q)))
                .filter(inv -> fromDate == null || fromDate.isBlank() || inv.getIssueDate().compareTo(fromDate) >= 0)
                .filter(inv -> toDate == null || toDate.isBlank() || inv.getIssueDate().compareTo(toDate) <= 0)
                .map(inv -> toDto(inv, itemsByInv.getOrDefault(inv.getId(), List.of())))
                .toList();
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getDetail(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        Optional<Invoice> opt = invoiceRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        Invoice inv = applyOverdueStatus(opt.get(), LocalDate.now().toString());
        List<InvoiceItem> items = itemRepo.findByInvoiceId(id);
        return ResponseEntity.ok(Map.of(
                "invoice", inv,
                "items", items,
                "requires_reconciliation", items.isEmpty(),
                "audit_logs", auditRepo.findByInvoiceIdOrderByCreatedAtDesc(id),
                "allocations", allocRepo.findByInvoiceId(id),
                "business", billingSupport.fetchBusinessConfig(userId)
        ));
    }

    @GetMapping("/shared/{token}")
    public ResponseEntity<?> getShared(@PathVariable String token) {
        Optional<Invoice> opt = invoiceRepo.findByShareToken(token);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        Invoice inv = applyOverdueStatus(opt.get(), LocalDate.now().toString());
        List<InvoiceItem> items = requireInvoiceItems(inv.getId());
        return ResponseEntity.ok(Map.of(
                "invoice", inv,
                "items", items,
                "business", billingSupport.fetchBusinessConfig(inv.getUserId())
        ));
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> create(
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody InvoiceRequest body
    ) {
        Map<String, Object> created = gstCalc.createInvoice(userId, toSpec(body));
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<?> updateDraft(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody InvoiceRequest body
    ) {
        Invoice inv = lockInvoice(id, userId);
        if (inv.isLocked() || !"DRAFT".equals(inv.getStatus())) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "error", "Finalized invoices cannot be modified. Issue a Credit Note or Debit Note instead."
            ));
        }

        String now = Instant.now().toString();
        itemRepo.deleteByInvoiceId(id);
        List<InvoiceItem> recomputed = gstCalc.populateAndCalculate(inv, toSpec(body), now);
        itemRepo.saveAll(recomputed);
        invoiceRepo.save(inv);
        gstCalc.logAudit(userId, id, "UPDATED_DRAFT", "Draft updated");
        return ResponseEntity.ok(Map.of("invoice", inv, "items", recomputed));
    }

    @PostMapping("/{id}/finalize")
    @Transactional
    public ResponseEntity<?> finalizeInvoice(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        Invoice inv = lockInvoice(id, userId);
        if (!"DRAFT".equals(inv.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invoice is already finalized"));
        }
        requireInvoiceItems(id);
        gstCalc.finalizeInternal(inv, userId, Instant.now().toString(), "Finalized and locked " + inv.getInvoiceNumber());
        return ResponseEntity.ok(inv);
    }

    @PostMapping("/{id}/convert")
    @Transactional
    public ResponseEntity<?> convertProformaToSales(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId
    ) {
        Invoice pro = lockInvoice(id, userId);
        if (!"PROFORMA".equals(pro.getDocType())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Only PROFORMA invoices can be converted to Sales Invoices"));
        }
        if (Set.of("CONVERTED", "CANCELLED").contains(pro.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This proforma is already converted or cancelled");
        }
        List<InvoiceItem> items = requireInvoiceItems(id);
        List<GstCalculationService.LineInput> lineInputs = items.stream().map(ii -> new GstCalculationService.LineInput(
                ii.getProductId(), ii.getProductName(), ii.getHsnSacCode(), ii.getQuantity(), ii.getUnitPrice(),
                ii.getDiscountType(), ii.getDiscountValue(), ii.getTaxRate(), ii.isTaxExempt()
        )).toList();

        GstCalculationService.InvoiceSpec spec = new GstCalculationService.InvoiceSpec(
                "SALES", pro.getId(), pro.getOrderId(), pro.getQuotationId(),
                pro.getCustomerId(), pro.getCustomerName(), pro.getCustomerGstin(),
                pro.getBillingAddress(), pro.getShippingAddress(), pro.getPlaceOfSupply(),
                pro.getSupplyType(), pro.getTaxMode(), pro.getInvoiceDiscountAmount(),
                pro.getShippingCharges(), pro.getAdditionalCharges(), pro.getRoundOffAmount() != 0.0,
                LocalDate.now().toString(), pro.getDueDate(), pro.getPaymentTerms(),
                pro.getTermsAndConditions(), "Converted from Proforma " + pro.getInvoiceNumber(), true, lineInputs
        );

        Map<String, Object> created = gstCalc.createInvoice(userId, spec);
        pro.setStatus("CONVERTED");
        pro.setLocked(true);
        pro.setUpdatedAt(Instant.now().toString());
        invoiceRepo.save(pro);
        gstCalc.logAudit(userId, pro.getId(), "CONVERTED", "Converted proforma into Tax Invoice");
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/{id}/duplicate")
    @Transactional
    public ResponseEntity<?> duplicate(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        Invoice src = invoiceRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Invoice not found"));
        List<InvoiceItem> items = requireInvoiceItems(id);
        List<GstCalculationService.LineInput> lineInputs = items.stream().map(ii -> new GstCalculationService.LineInput(
                ii.getProductId(), ii.getProductName(), ii.getHsnSacCode(), ii.getQuantity(), ii.getUnitPrice(),
                ii.getDiscountType(), ii.getDiscountValue(), ii.getTaxRate(), ii.isTaxExempt()
        )).toList();

        GstCalculationService.InvoiceSpec spec = new GstCalculationService.InvoiceSpec(
                src.getDocType(), null, null, null, src.getCustomerId(), src.getCustomerName(),
                src.getCustomerGstin(), src.getBillingAddress(), src.getShippingAddress(),
                src.getPlaceOfSupply(), src.getSupplyType(), src.getTaxMode(),
                src.getInvoiceDiscountAmount(), src.getShippingCharges(), src.getAdditionalCharges(),
                src.getRoundOffAmount() != 0.0, LocalDate.now().toString(), src.getDueDate(),
                src.getPaymentTerms(), src.getTermsAndConditions(), src.getNotes(), false, lineInputs
        );

        return ResponseEntity.status(HttpStatus.CREATED).body(gstCalc.createInvoice(userId, spec));
    }

    @PostMapping("/{id}/share")
    @Transactional
    public ResponseEntity<?> share(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        Invoice inv = lockInvoice(id, userId);
        requireInvoiceItems(id);
        if (inv.getShareToken() == null || inv.getShareToken().isBlank()) {
            inv.setShareToken(UUID.randomUUID().toString().replace("-", ""));
            inv.setUpdatedAt(Instant.now().toString());
            invoiceRepo.save(inv);
        }
        gstCalc.logAudit(userId, id, "SHARED", "Share link generated");
        return ResponseEntity.ok(Map.of(
                "share_token", inv.getShareToken(),
                "share_path", "/api/invoices/shared/" + inv.getShareToken()
        ));
    }

    @PostMapping("/{id}/cancel")
    @Transactional
    public ResponseEntity<?> cancel(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestBody(required = false) Map<String, String> body
    ) {
        Invoice inv = lockInvoice(id, userId);
        if ("CANCELLED".equals(inv.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invoice is already cancelled"));
        }
        requireInvoiceItems(id);
        if ("CONVERTED".equals(inv.getStatus()) || inv.getPaidAmount() > 0 || !allocRepo.findByInvoiceId(id).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Reconcile the linked invoice or payments before cancellation");
        }
        if (inv.isLocked() && "CREDIT_NOTE".equals(inv.getDocType())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Use a reversing document for an issued credit note");
        }

        String now = Instant.now().toString();
        String reason = body != null && body.get("reason") != null && !body.get("reason").isBlank()
                ? body.get("reason").trim() : "Cancelled by administrator";

        if (inv.isLocked() && ("SALES".equals(inv.getDocType()) || "DEBIT_NOTE".equals(inv.getDocType()))) {
            billingSupport.postCustomerTransaction(userId, inv.getCustomerId(), "REFUND",
                    inv.getTotalAmount(),
                    inv.getInvoiceNumber(), null, "Invoice cancellation reversal: " + reason);
        }

        inv.setStatus("CANCELLED");
        inv.setLocked(true);
        inv.setCancelReason(reason);
        inv.setCancelledAt(now);
        inv.setBalanceDue(0.0);
        inv.setUpdatedAt(now);
        invoiceRepo.save(inv);
        gstCalc.logAudit(userId, id, "CANCELLED", reason);

        return ResponseEntity.ok(inv);
    }

    private Invoice lockInvoice(String id, String userId) {
        return invoiceRepo.lockByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invoice not found"));
    }

    private List<InvoiceItem> requireInvoiceItems(String id) {
        List<InvoiceItem> items = itemRepo.findByInvoiceId(id);
        if (items.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Invoice lines are missing. Reconcile this invoice against the original issued document.");
        }
        return items;
    }

    private GstCalculationService.InvoiceSpec toSpec(InvoiceRequest body) {
        List<GstCalculationService.LineInput> items = body.items().stream().map(li -> new GstCalculationService.LineInput(
                li.product_id(), li.product_name().trim(), li.hsn_sac_code(),
                li.quantity(), li.unit_price(),
                li.discount_type() != null ? li.discount_type() : "FLAT",
                li.discount_value() != null ? li.discount_value() : 0.0,
                li.tax_rate() != null ? li.tax_rate() : 5.0,
                Boolean.TRUE.equals(li.tax_exempt())
        )).toList();

        return new GstCalculationService.InvoiceSpec(
                body.doc_type(), body.parent_invoice_id(), body.order_id(), body.quotation_id(),
                body.customer_id(), body.customer_name(), body.customer_gstin(),
                body.billing_address(), body.shipping_address(), body.place_of_supply(),
                body.supply_type(), body.tax_mode(),
                body.invoice_discount_amount() != null ? body.invoice_discount_amount() : 0.0,
                body.shipping_charges() != null ? body.shipping_charges() : 0.0,
                body.additional_charges() != null ? body.additional_charges() : 0.0,
                Boolean.TRUE.equals(body.auto_round_off()),
                body.issue_date(), body.due_date(), body.payment_terms(),
                body.terms_and_conditions(), body.notes(), Boolean.TRUE.equals(body.issue_now()), items
        );
    }

    private Invoice applyOverdueStatus(Invoice inv, String today) {
        if (("UNPAID".equals(inv.getStatus()) || "PARTIAL".equals(inv.getStatus()))
                && inv.getDueDate() != null && !inv.getDueDate().isBlank()
                && inv.getDueDate().compareTo(today) < 0 && inv.getBalanceDue() > 0.01) {
            inv.setStatus("OVERDUE");
        }
        return inv;
    }

    private Map<String, Object> toDto(Invoice inv, List<InvoiceItem> items) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", inv.getId());
        m.put("invoice_number", inv.getInvoiceNumber());
        m.put("financial_year", inv.getFinancialYear());
        m.put("doc_type", inv.getDocType());
        m.put("parent_invoice_id", inv.getParentInvoiceId());
        m.put("order_id", inv.getOrderId());
        m.put("customer_id", inv.getCustomerId());
        m.put("customer_name", inv.getCustomerName());
        m.put("customer_gstin", inv.getCustomerGstin());
        m.put("supply_type", inv.getSupplyType());
        m.put("tax_mode", inv.getTaxMode());
        m.put("subtotal", inv.getSubtotal());
        m.put("cgst_amount", inv.getCgstAmount());
        m.put("sgst_amount", inv.getSgstAmount());
        m.put("igst_amount", inv.getIgstAmount());
        m.put("tax_amount", inv.getTaxAmount());
        m.put("shipping_charges", inv.getShippingCharges());
        m.put("additional_charges", inv.getAdditionalCharges());
        m.put("round_off_amount", inv.getRoundOffAmount());
        m.put("total_amount", inv.getTotalAmount());
        m.put("paid_amount", inv.getPaidAmount());
        m.put("balance_due", inv.getBalanceDue());
        m.put("status", inv.getStatus());
        m.put("issue_date", inv.getIssueDate());
        m.put("due_date", inv.getDueDate());
        m.put("is_locked", inv.isLocked());
        m.put("share_token", inv.getShareToken());
        m.put("created_at", inv.getCreatedAt());
        m.put("items", items);
        return m;
    }
}
