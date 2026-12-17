package com.futurekart.order.controller;

import com.futurekart.order.entity.*;
import com.futurekart.order.repository.*;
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
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/quotations")
public class QuotationController {

    public record QuoteLineInput(
            String product_id,
            @NotBlank String product_name,
            @NotNull @Min(1) Integer quantity,
            @NotNull @DecimalMin("0.01") Double unit_price,
            Double discount_amount,
            Double tax_rate
    ) {}

    public record QuotationRequest(
            String customer_id,
            String customer_name,
            String valid_until,
            Double discount_amount,
            String notes,
            String terms_and_conditions,
            @NotEmpty @Valid List<QuoteLineInput> items
    ) {}

    private final QuotationRepository quoteRepo;
    private final QuotationItemRepository quoteItemRepo;
    private final OrderRepository orderRepo;
    private final OrderItemRepository orderItemRepo;
    private final BillingSupportService billingSupport;
    private final GstCalculationService gstCalc;
    private final RestClient inventoryClient;

    public QuotationController(
            QuotationRepository quoteRepo,
            QuotationItemRepository quoteItemRepo,
            OrderRepository orderRepo,
            OrderItemRepository orderItemRepo,
            BillingSupportService billingSupport,
            GstCalculationService gstCalc,
            RestClient.Builder restClientBuilder
    ) {
        this.quoteRepo = quoteRepo;
        this.quoteItemRepo = quoteItemRepo;
        this.orderRepo = orderRepo;
        this.orderItemRepo = orderItemRepo;
        this.billingSupport = billingSupport;
        this.gstCalc = gstCalc;
        this.inventoryClient = restClientBuilder.baseUrl("http://inventory-service").build();
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestHeader("X-User-Id") String userId) {
        List<Quotation> list = quoteRepo.findByUserIdOrderByCreatedAtDesc(userId);
        if (list.isEmpty()) return List.of();
        List<String> ids = list.stream().map(Quotation::getId).toList();
        Map<String, List<QuotationItem>> byQuote = quoteItemRepo.findByQuotationIdIn(ids).stream()
                .collect(Collectors.groupingBy(QuotationItem::getQuotationId));
        return list.stream().map(q -> toDto(q, byQuote.getOrDefault(q.getId(), List.of()))).toList();
    }

    @GetMapping("/shared/{token}")
    public ResponseEntity<?> viewShared(@PathVariable String token) {
        Optional<Quotation> opt = quoteRepo.findByShareToken(token);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        Quotation q = opt.get();
        List<QuotationItem> items = quoteItemRepo.findByQuotationId(q.getId());
        Map<String, Object> biz = billingSupport.fetchBusinessConfig(q.getUserId());
        return ResponseEntity.ok(Map.of("quotation", q, "items", items, "business", biz));
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> create(
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody QuotationRequest body
    ) {
        String now = Instant.now().toString();
        Quotation q = new Quotation();
        q.setId(UUID.randomUUID().toString());
        q.setUserId(userId);
        q.setQuoteNumber(billingSupport.nextDocumentNumber(userId, "QUOTATION", null));
        q.setStatus("DRAFT");
        q.setCreatedAt(now);
        List<QuotationItem> items = saveFieldsAndItems(q, body, now);
        return ResponseEntity.status(HttpStatus.CREATED).body(toDto(q, items));
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<?> update(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody QuotationRequest body
    ) {
        Quotation q = quoteRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Quotation not found"));
        if ("CONVERTED".equals(q.getStatus())) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Converted quotations cannot be edited"));
        }
        quoteItemRepo.deleteByQuotationId(id);
        List<QuotationItem> items = saveFieldsAndItems(q, body, Instant.now().toString());
        return ResponseEntity.ok(toDto(q, items));
    }

    @PostMapping("/{id}/duplicate")
    @Transactional
    public ResponseEntity<?> duplicate(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId
    ) {
        Quotation src = quoteRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Quotation not found"));
        List<QuotationItem> srcItems = quoteItemRepo.findByQuotationId(id);

        String now = Instant.now().toString();
        Quotation copy = new Quotation();
        copy.setId(UUID.randomUUID().toString());
        copy.setUserId(userId);
        copy.setQuoteNumber(billingSupport.nextDocumentNumber(userId, "QUOTATION", null));
        copy.setCustomerId(src.getCustomerId());
        copy.setCustomerName(src.getCustomerName());
        copy.setValidUntil(src.getValidUntil());
        copy.setStatus("DRAFT");
        copy.setSubtotal(src.getSubtotal());
        copy.setDiscountAmount(src.getDiscountAmount());
        copy.setTaxAmount(src.getTaxAmount());
        copy.setTotalAmount(src.getTotalAmount());
        copy.setNotes(src.getNotes());
        copy.setTermsAndConditions(src.getTermsAndConditions());
        copy.setCreatedAt(now);
        copy.setUpdatedAt(now);
        quoteRepo.save(copy);

        List<QuotationItem> copyItems = srcItems.stream().map(si -> {
            QuotationItem qi = new QuotationItem();
            qi.setId(UUID.randomUUID().toString());
            qi.setQuotationId(copy.getId());
            qi.setProductId(si.getProductId());
            qi.setProductName(si.getProductName());
            qi.setQuantity(si.getQuantity());
            qi.setUnitPrice(si.getUnitPrice());
            qi.setDiscountAmount(si.getDiscountAmount());
            qi.setTaxRate(si.getTaxRate());
            qi.setTaxAmount(si.getTaxAmount());
            qi.setLineTotal(si.getLineTotal());
            return qi;
        }).toList();
        quoteItemRepo.saveAll(copyItems);

        return ResponseEntity.status(HttpStatus.CREATED).body(toDto(copy, copyItems));
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public ResponseEntity<?> updateStatus(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestBody Map<String, String> body
    ) {
        Quotation q = quoteRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Quotation not found"));
        String next = String.valueOf(body.getOrDefault("status", "SENT")).toUpperCase();
        if (!Set.of("DRAFT", "SENT", "APPROVED", "REJECTED", "EXPIRED").contains(next)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid quotation status"));
        }
        q.setStatus(next);
        q.setUpdatedAt(Instant.now().toString());
        quoteRepo.save(q);
        return ResponseEntity.ok(toDto(q, quoteItemRepo.findByQuotationId(id)));
    }

    @PostMapping("/{id}/share")
    @Transactional
    public ResponseEntity<?> share(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        Quotation q = quoteRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Quotation not found"));
        if (q.getShareToken() == null || q.getShareToken().isBlank()) {
            q.setShareToken(UUID.randomUUID().toString().replace("-", ""));
        }
        if ("DRAFT".equals(q.getStatus())) {
            q.setStatus("SENT");
        }
        q.setUpdatedAt(Instant.now().toString());
        quoteRepo.save(q);
        return ResponseEntity.ok(Map.of(
                "share_token", q.getShareToken(),
                "share_path", "/api/quotations/shared/" + q.getShareToken(),
                "quotation", q
        ));
    }

    @PostMapping("/{id}/convert-order")
    @Transactional
    public ResponseEntity<?> convertToOrder(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId
    ) {
        Quotation q = quoteRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Quotation not found"));
        if ("REJECTED".equals(q.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Rejected quotations cannot be converted"));
        }
        List<QuotationItem> items = quoteItemRepo.findByQuotationId(id);
        List<Map<String, Object>> stockReqs = items.stream()
                .filter(i -> i.getProductId() != null && !i.getProductId().isBlank())
                .map(i -> Map.<String, Object>of("product_id", i.getProductId(), "quantity", i.getQuantity()))
                .toList();
        if (!stockReqs.isEmpty()) {
            inventoryClient.post()
                    .uri("/api/products/deduct-stock")
                    .header("X-User-Id", userId)
                    .body(stockReqs)
                    .retrieve()
                    .toBodilessEntity();
        }

        String now = Instant.now().toString();
        String orderId = UUID.randomUUID().toString();
        Order order = new Order();
        order.setId(orderId);
        order.setOrderNumber(orderRepo.findMaxOrderNumber() + 1);
        order.setUserId(userId);
        order.setCustomerId(q.getCustomerId());
        order.setCustomerName(q.getCustomerName());
        order.setSubtotal(q.getSubtotal());
        order.setDiscountAmount(q.getDiscountAmount());
        order.setTax(q.getTaxAmount());
        order.setTotal(q.getTotalAmount());
        order.setStatus("CONFIRMED");
        order.setOrderSource("QUOTATION");
        order.setQuotationId(q.getId());
        order.setNotes("Converted from " + q.getQuoteNumber());
        order.setStatusHistoryJson("[{\"status\":\"CONFIRMED\",\"at\":\"" + now + "\",\"note\":\"From quotation " + q.getQuoteNumber() + "\"}]");
        order.setCreatedAt(now);
        orderRepo.save(order);

        for (QuotationItem qi : items) {
            OrderItem oi = new OrderItem();
            oi.setId(UUID.randomUUID().toString());
            oi.setOrderId(orderId);
            oi.setProductId(qi.getProductId());
            oi.setProductName(qi.getProductName());
            oi.setQuantity(qi.getQuantity());
            oi.setFulfilledQty(0);
            oi.setUnitPrice(qi.getUnitPrice());
            oi.setDiscountAmount(qi.getDiscountAmount());
            oi.setTaxRate(qi.getTaxRate());
            oi.setTaxAmount(qi.getTaxAmount());
            oi.setTotalPrice(qi.getLineTotal());
            oi.setCreatedAt(now);
            orderItemRepo.save(oi);
        }

        q.setStatus("CONVERTED");
        q.setConvertedOrderId(orderId);
        q.setUpdatedAt(now);
        quoteRepo.save(q);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("order", order, "quotation", q));
    }

    @PostMapping("/{id}/convert-invoice")
    @Transactional
    public ResponseEntity<?> convertToInvoice(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "finalize", defaultValue = "false") boolean finalize
    ) {
        Quotation q = quoteRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Quotation not found"));
        List<QuotationItem> items = quoteItemRepo.findByQuotationId(id);

        List<GstCalculationService.LineInput> lineInputs = items.stream().map(qi -> new GstCalculationService.LineInput(
                qi.getProductId(), qi.getProductName(), null, qi.getQuantity(), qi.getUnitPrice(),
                "FLAT", qi.getDiscountAmount() != null ? qi.getDiscountAmount() : 0.0,
                qi.getTaxRate() != null ? qi.getTaxRate() : 5.0, false
        )).toList();

        GstCalculationService.InvoiceSpec spec = new GstCalculationService.InvoiceSpec(
                "SALES", null, null, q.getId(), q.getCustomerId(), q.getCustomerName(),
                null, null, null, null, "INTRA_STATE", "EXCLUSIVE",
                q.getDiscountAmount() != null ? q.getDiscountAmount() : 0.0,
                0.0, 0.0, false, null, null, "Net 15", q.getTermsAndConditions(),
                "Converted from Quotation " + q.getQuoteNumber(), finalize, lineInputs
        );

        Map<String, Object> created = gstCalc.createInvoice(userId, spec);
        Invoice inv = (Invoice) created.get("invoice");
        q.setStatus("CONVERTED");
        q.setConvertedInvoiceId(inv.getId());
        q.setUpdatedAt(Instant.now().toString());
        quoteRepo.save(q);

        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    private List<QuotationItem> saveFieldsAndItems(Quotation q, QuotationRequest body, String now) {
        billingSupport.requireOwnedCustomer(q.getUserId(), body.customer_id());
        q.setCustomerId(body.customer_id() != null && !body.customer_id().isBlank() ? body.customer_id() : null);
        q.setCustomerName(body.customer_name() != null && !body.customer_name().isBlank() ? body.customer_name().trim() : "Walk-in Customer");
        q.setValidUntil(body.valid_until());
        q.setNotes(body.notes());
        q.setTermsAndConditions(body.terms_and_conditions());
        q.setUpdatedAt(now);

        double subtotal = 0.0;
        double taxTotal = 0.0;
        List<QuotationItem> items = new ArrayList<>();
        for (QuoteLineInput in : body.items()) {
            double disc = BillingSupportService.round2(in.discount_amount() != null ? Math.max(0.0, in.discount_amount()) : 0.0);
            double lineSub = BillingSupportService.round2(Math.max(0.0, (in.unit_price() * in.quantity()) - disc));
            double rate = in.tax_rate() != null ? Math.max(0.0, in.tax_rate()) : 5.0;
            double lineTax = BillingSupportService.round2(lineSub * (rate / 100.0));
            subtotal += lineSub;
            taxTotal += lineTax;

            QuotationItem qi = new QuotationItem();
            qi.setId(UUID.randomUUID().toString());
            qi.setQuotationId(q.getId());
            qi.setProductId(in.product_id());
            qi.setProductName(in.product_name().trim());
            qi.setQuantity(in.quantity());
            qi.setUnitPrice(BillingSupportService.round2(in.unit_price()));
            qi.setDiscountAmount(disc);
            qi.setTaxRate(rate);
            qi.setTaxAmount(lineTax);
            qi.setLineTotal(BillingSupportService.round2(lineSub + lineTax));
            items.add(qi);
        }

        double quoteDisc = BillingSupportService.round2(body.discount_amount() != null ? Math.min(subtotal, Math.max(0.0, body.discount_amount())) : 0.0);
        q.setSubtotal(BillingSupportService.round2(subtotal));
        q.setDiscountAmount(quoteDisc);
        q.setTaxAmount(BillingSupportService.round2(taxTotal));
        q.setTotalAmount(BillingSupportService.round2(Math.max(0.0, subtotal - quoteDisc + taxTotal)));
        quoteRepo.save(q);
        quoteItemRepo.saveAll(items);
        return items;
    }

    private Map<String, Object> toDto(Quotation q, List<QuotationItem> items) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", q.getId());
        m.put("quote_number", q.getQuoteNumber());
        m.put("customer_id", q.getCustomerId());
        m.put("customer_name", q.getCustomerName());
        m.put("valid_until", q.getValidUntil());
        m.put("status", q.getStatus());
        m.put("subtotal", q.getSubtotal());
        m.put("discount_amount", q.getDiscountAmount());
        m.put("tax_amount", q.getTaxAmount());
        m.put("total_amount", q.getTotalAmount());
        m.put("notes", q.getNotes());
        m.put("terms_and_conditions", q.getTermsAndConditions());
        m.put("share_token", q.getShareToken());
        m.put("converted_order_id", q.getConvertedOrderId());
        m.put("converted_invoice_id", q.getConvertedInvoiceId());
        m.put("created_at", q.getCreatedAt());
        m.put("items", items);
        return m;
    }
}
