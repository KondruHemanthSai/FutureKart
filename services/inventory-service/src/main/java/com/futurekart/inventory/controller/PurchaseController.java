package com.futurekart.inventory.controller;

import com.futurekart.inventory.entity.*;
import com.futurekart.inventory.repository.*;
import com.futurekart.inventory.security.RbacGuard;
import com.futurekart.inventory.service.StockLedgerService;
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

import java.time.Instant;
import java.nio.charset.StandardCharsets;
import java.util.*;

@RestController
@RequestMapping("/api/purchases")
public class PurchaseController {

    public record PoItemInput(
            @NotBlank String product_id,
            @NotNull @Min(1) Integer ordered_qty,
            @NotNull @DecimalMin("0.01") Double unit_cost,
            Double tax_rate
    ) {}

    public record CreatePoRequest(
            @NotBlank(message = "Supplier is required") String supplier_id,
            String warehouse_id,
            String expected_date,
            String notes,
            @NotEmpty(message = "At least one item is required") @Valid List<PoItemInput> items
    ) {}

    public record GrnLineInput(
            @NotBlank String po_item_id,
            @NotNull @Min(1) Integer received_qty,
            String batch_number,
            String expiry_date
    ) {}

    public record CreateGrnRequest(
            String warehouse_id,
            String notes,
            @NotEmpty(message = "GRN items cannot be empty") @Valid List<GrnLineInput> items
    ) {}

    public record CreatePurchaseInvoiceRequest(
            String po_id,
            String grn_id,
            @NotBlank String supplier_id,
            @NotBlank String invoice_number,
            @NotNull @DecimalMin("0.01") Double subtotal,
            @DecimalMin("0.0") Double tax_amount,
            String due_date,
            String notes
    ) {}

    public record PayInvoiceRequest(
            @NotNull @DecimalMin("0.01") Double amount,
            String payment_mode,
            String reference_no,
            String notes
    ) {}

    public record PurchaseReturnRequest(
            String po_id,
            @NotBlank String supplier_id,
            String warehouse_id,
            @NotBlank String product_id,
            @NotNull @Min(1) Integer quantity,
            @DecimalMin("0.01") Double unit_cost,
            String reason
    ) {}

    private final PurchaseOrderRepository poRepo;
    private final PurchaseOrderItemRepository poItemRepo;
    private final GoodsReceivedNoteRepository grnRepo;
    private final GrnItemRepository grnItemRepo;
    private final PurchaseInvoiceRepository invoiceRepo;
    private final PurchaseReturnRepository returnRepo;
    private final SupplierRepository supplierRepo;
    private final SupplierTransactionRepository supplierTxRepo;
    private final ProductRepository productRepo;
    private final ProductBatchRepository batchRepo;
    private final StockLedgerService ledgerService;

    public PurchaseController(
            PurchaseOrderRepository poRepo,
            PurchaseOrderItemRepository poItemRepo,
            GoodsReceivedNoteRepository grnRepo,
            GrnItemRepository grnItemRepo,
            PurchaseInvoiceRepository invoiceRepo,
            PurchaseReturnRepository returnRepo,
            SupplierRepository supplierRepo,
            SupplierTransactionRepository supplierTxRepo,
            ProductRepository productRepo,
            ProductBatchRepository batchRepo,
            StockLedgerService ledgerService
    ) {
        this.poRepo = poRepo;
        this.poItemRepo = poItemRepo;
        this.grnRepo = grnRepo;
        this.grnItemRepo = grnItemRepo;
        this.invoiceRepo = invoiceRepo;
        this.returnRepo = returnRepo;
        this.supplierRepo = supplierRepo;
        this.supplierTxRepo = supplierTxRepo;
        this.productRepo = productRepo;
        this.batchRepo = batchRepo;
        this.ledgerService = ledgerService;
    }

    @GetMapping("/orders")
    public ResponseEntity<?> listOrders(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms
    ) {
        if (!RbacGuard.hasPermission(role, perms, "suppliers:view") && !RbacGuard.hasPermission(role, perms, "inventory:view")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Insufficient permission"));
        }
        List<PurchaseOrder> pos = poRepo.findByUserIdOrderByCreatedAtDesc(userId);
        List<String> poIds = pos.stream().map(PurchaseOrder::getId).toList();
        Map<String, List<PurchaseOrderItem>> itemsByPo = new HashMap<>();
        if (!poIds.isEmpty()) {
            for (PurchaseOrderItem it : poItemRepo.findByPoIdIn(poIds)) {
                itemsByPo.computeIfAbsent(it.getPoId(), k -> new ArrayList<>()).add(it);
            }
        }
        List<Map<String, Object>> result = pos.stream().map(po -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", po.getId());
            m.put("po_number", po.getPoNumber());
            m.put("supplier_id", po.getSupplierId());
            m.put("supplier_name", po.getSupplierName());
            m.put("warehouse_id", po.getWarehouseId());
            m.put("status", po.getStatus());
            m.put("expected_date", po.getExpectedDate());
            m.put("subtotal", po.getSubtotal());
            m.put("tax_amount", po.getTaxAmount());
            m.put("total_amount", po.getTotalAmount());
            m.put("notes", po.getNotes());
            m.put("approved_at", po.getApprovedAt());
            m.put("created_at", po.getCreatedAt());
            m.put("items", itemsByPo.getOrDefault(po.getId(), List.of()));
            return m;
        }).toList();
        return ResponseEntity.ok(result);
    }

    @PostMapping("/orders")
    @Transactional
    public ResponseEntity<?> createPo(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody CreatePoRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing inventory:edit permission"));
        }
        Supplier supplier = supplierRepo.findByIdAndUserId(body.supplier_id(), userId)
                .orElseThrow(() -> new IllegalArgumentException("Supplier not found"));
        String whId = (body.warehouse_id() != null && !body.warehouse_id().isBlank())
                ? body.warehouse_id()
                : ledgerService.ensureDefaultWarehouse(userId).getId();

        String poId = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        String poNo = "PO-" + (1000 + poRepo.findByUserIdOrderByCreatedAtDesc(userId).size() + 1);

        double subtotal = 0.0;
        double tax = 0.0;
        List<PurchaseOrderItem> lineItems = new ArrayList<>();

        for (PoItemInput line : body.items()) {
            Product prod = productRepo.findByIdAndUserId(line.product_id(), userId)
                    .orElseThrow(() -> new IllegalArgumentException("Product not found: " + line.product_id()));
            double rate = line.tax_rate() != null ? line.tax_rate() : (prod.getTaxRate() != null ? prod.getTaxRate() : 5.0);
            double lineSub = line.unit_cost() * line.ordered_qty();
            double lineTax = lineSub * (rate / 100.0);
            subtotal += lineSub;
            tax += lineTax;

            PurchaseOrderItem poi = new PurchaseOrderItem();
            poi.setId(UUID.randomUUID().toString());
            poi.setPoId(poId);
            poi.setProductId(prod.getId());
            poi.setProductName(prod.getName());
            poi.setOrderedQty(line.ordered_qty());
            poi.setReceivedQty(0);
            poi.setUnitCost(round2(line.unit_cost()));
            poi.setTaxRate(rate);
            poi.setLineTotal(round2(lineSub + lineTax));
            lineItems.add(poi);
        }

        PurchaseOrder po = new PurchaseOrder();
        po.setId(poId);
        po.setUserId(userId);
        po.setPoNumber(poNo);
        po.setSupplierId(supplier.getId());
        po.setSupplierName(supplier.getName());
        po.setWarehouseId(whId);
        po.setStatus("DRAFT");
        po.setExpectedDate(body.expected_date());
        po.setSubtotal(round2(subtotal));
        po.setTaxAmount(round2(tax));
        po.setTotalAmount(round2(subtotal + tax));
        po.setNotes(body.notes());
        po.setCreatedAt(now);
        po.setUpdatedAt(now);
        poRepo.save(po);
        poItemRepo.saveAll(lineItems);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("order", po, "items", lineItems));
    }

    @PatchMapping("/orders/{id}/approve")
    @Transactional
    public ResponseEntity<?> approvePo(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms
    ) {
        if (!RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing inventory:edit permission"));
        }
        PurchaseOrder po = poRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Purchase order not found"));
        if (!"DRAFT".equals(po.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Only DRAFT purchase orders can be approved"));
        }
        String now = Instant.now().toString();
        po.setStatus("APPROVED");
        po.setApprovedAt(now);
        po.setUpdatedAt(now);
        return ResponseEntity.ok(poRepo.save(po));
    }

    @PostMapping("/orders/{id}/grn")
    @Transactional
    public ResponseEntity<?> recordGrn(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @RequestHeader(value = "Idempotency-Key", required = false) String receiptKey,
            @Valid @RequestBody CreateGrnRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing inventory:edit permission"));
        }
        PurchaseOrder po = poRepo.lockByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Purchase order not found"));
        String whId = (body.warehouse_id() != null && !body.warehouse_id().isBlank()) ? body.warehouse_id() : po.getWarehouseId();
        String grnId = receiptKey == null ? UUID.randomUUID().toString()
                : UUID.nameUUIDFromBytes((userId + ":" + id + ":" + UUID.fromString(receiptKey))
                    .getBytes(StandardCharsets.UTF_8)).toString();
        var prior = grnRepo.findById(grnId);
        if (prior.isPresent()) {
            var receipt = prior.get();
            var items = grnItemRepo.findByGrnIdIn(List.of(grnId));
            var previousLines = items.stream()
                    .map(line -> new GrnLineInput(line.getPoItemId(), line.getReceivedQty(), line.getBatchNumber(), line.getExpiryDate()))
                    .toList();
            if (!Objects.equals(whId, receipt.getWarehouseId()) || !Objects.equals(body.notes(), receipt.getNotes())
                    || !sameLines(previousLines, body.items())) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "This receipt key was already used for different details"));
            }
            return ResponseEntity.ok(Map.of("grn", receipt, "items", items, "po_status", po.getStatus()));
        }
        if ("CANCELLED".equals(po.getStatus()) || "RECEIVED".equals(po.getStatus()) || "DRAFT".equals(po.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "PO must be APPROVED or PARTIAL to receive goods (current: " + po.getStatus() + ")"));
        }

        List<PurchaseOrderItem> poItems = poItemRepo.findByPoId(po.getId());
        Map<String, PurchaseOrderItem> byItemId = new HashMap<>();
        for (PurchaseOrderItem pi : poItems) byItemId.put(pi.getId(), pi);

        String now = Instant.now().toString();
        String grnNo = "GRN-" + (grnRepo.findByUserIdOrderByCreatedAtDesc(userId).size() + 101);

        GoodsReceivedNote grn = new GoodsReceivedNote();
        grn.setId(grnId);
        grn.setUserId(userId);
        grn.setGrnNumber(grnNo);
        grn.setPoId(po.getId());
        grn.setWarehouseId(whId);
        grn.setSupplierId(po.getSupplierId());
        grn.setNotes(body.notes());
        grn.setReceivedAt(now);
        grn.setCreatedAt(now);
        grnRepo.save(grn);

        List<GrnItem> savedGrnItems = new ArrayList<>();
        for (GrnLineInput line : body.items()) {
            PurchaseOrderItem poi = byItemId.get(line.po_item_id());
            if (poi == null) {
                throw new IllegalArgumentException("Invalid PO item ID: " + line.po_item_id());
            }
            int remaining = poi.getOrderedQty() - poi.getReceivedQty();
            if (line.received_qty() > remaining) {
                throw new IllegalArgumentException(
                        "Cannot receive " + line.received_qty() + " for " + poi.getProductName() + " (remaining: " + remaining + ")");
            }

            poi.setReceivedQty(poi.getReceivedQty() + line.received_qty());
            poItemRepo.save(poi);

            Product prod = productRepo.findByIdAndUserId(poi.getProductId(), userId)
                    .orElseThrow(() -> new IllegalArgumentException("Product not found"));
            prod.setCostPrice(poi.getUnitCost());

            String batchId = null;
            if (line.batch_number() != null && !line.batch_number().isBlank()) {
                ProductBatch b = new ProductBatch();
                b.setId(UUID.randomUUID().toString());
                b.setUserId(userId);
                b.setProductId(prod.getId());
                b.setWarehouseId(whId);
                b.setBatchNumber(line.batch_number().trim().toUpperCase());
                b.setExpiryDate(line.expiry_date());
                b.setQuantity(0);
                b.setCostPrice(poi.getUnitCost());
                b.setCreatedAt(now);
                batchRepo.save(b);
                batchId = b.getId();
            }

            ledgerService.applyMovement(userId, prod, whId, batchId, "STOCK_IN", line.received_qty(),
                    poi.getUnitCost(), "GRN", grnNo, "Goods received against " + po.getPoNumber());

            GrnItem gi = new GrnItem();
            gi.setId(UUID.randomUUID().toString());
            gi.setGrnId(grnId);
            gi.setPoItemId(poi.getId());
            gi.setProductId(prod.getId());
            gi.setProductName(prod.getName());
            gi.setReceivedQty(line.received_qty());
            gi.setBatchNumber(line.batch_number());
            gi.setExpiryDate(line.expiry_date());
            gi.setUnitCost(poi.getUnitCost());
            savedGrnItems.add(grnItemRepo.save(gi));
        }

        boolean allReceived = poItems.stream().allMatch(pi -> pi.getReceivedQty() >= pi.getOrderedQty());
        po.setStatus(allReceived ? "RECEIVED" : "PARTIAL");
        po.setUpdatedAt(now);
        poRepo.save(po);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "grn", grn,
                "items", savedGrnItems,
                "po_status", po.getStatus()
        ));
    }

    private boolean sameLines(List<GrnLineInput> previous, List<GrnLineInput> requested) {
        var remaining = new ArrayList<>(previous);
        return requested.stream().allMatch(remaining::remove) && remaining.isEmpty();
    }

    @GetMapping("/grns")
    public List<Map<String, Object>> listGrns(@RequestHeader("X-User-Id") String userId) {
        List<GoodsReceivedNote> grns = grnRepo.findByUserIdOrderByCreatedAtDesc(userId);
        List<String> ids = grns.stream().map(GoodsReceivedNote::getId).toList();
        Map<String, List<GrnItem>> byGrn = new HashMap<>();
        if (!ids.isEmpty()) {
            for (GrnItem gi : grnItemRepo.findByGrnIdIn(ids)) {
                byGrn.computeIfAbsent(gi.getGrnId(), k -> new ArrayList<>()).add(gi);
            }
        }
        return grns.stream().map(g -> Map.<String, Object>of(
                "grn", g,
                "items", byGrn.getOrDefault(g.getId(), List.of())
        )).toList();
    }

    @GetMapping("/invoices")
    public List<PurchaseInvoice> listPurchaseInvoices(@RequestHeader("X-User-Id") String userId) {
        return invoiceRepo.findByUserIdOrderByCreatedAtDesc(userId);
    }

    @PostMapping("/invoices")
    @Transactional
    public ResponseEntity<?> createPurchaseInvoice(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody CreatePurchaseInvoiceRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "suppliers:edit") && !RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Insufficient permission"));
        }
        Supplier supplier = supplierRepo.findByIdAndUserId(body.supplier_id(), userId)
                .orElseThrow(() -> new IllegalArgumentException("Supplier not found"));

        String now = Instant.now().toString();
        double tax = body.tax_amount() != null ? body.tax_amount() : 0.0;
        double total = round2(body.subtotal() + tax);

        PurchaseInvoice inv = new PurchaseInvoice();
        inv.setId(UUID.randomUUID().toString());
        inv.setUserId(userId);
        inv.setInvoiceNumber(body.invoice_number().trim().toUpperCase());
        inv.setPoId(body.po_id());
        inv.setGrnId(body.grn_id());
        inv.setSupplierId(supplier.getId());
        inv.setSupplierName(supplier.getName());
        inv.setSubtotal(round2(body.subtotal()));
        inv.setTaxAmount(round2(tax));
        inv.setTotalAmount(total);
        inv.setPaidAmount(0.0);
        inv.setStatus("UNPAID");
        inv.setInvoiceDate(now);
        inv.setDueDate(body.due_date());
        inv.setNotes(body.notes());
        inv.setCreatedAt(now);
        invoiceRepo.save(inv);

        recordSupplierLedger(userId, supplier, "PURCHASE", inv.getInvoiceNumber(), total, 0.0, null,
                "Purchase Invoice " + inv.getInvoiceNumber(), now);

        return ResponseEntity.status(HttpStatus.CREATED).body(inv);
    }

    @PostMapping("/invoices/{id}/pay")
    @Transactional
    public ResponseEntity<?> payPurchaseInvoice(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody PayInvoiceRequest body
    ) {
        PurchaseInvoice inv = invoiceRepo.lockByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Purchase invoice not found"));
        Supplier supplier = supplierRepo.findByIdAndUserId(inv.getSupplierId(), userId)
                .orElseThrow(() -> new IllegalArgumentException("Supplier not found"));

        double remaining = round2(inv.getTotalAmount() - inv.getPaidAmount());
        if (round2(body.amount()) > remaining) {
            return ResponseEntity.badRequest().body(Map.of("error", "Payment exceeds remaining balance (" + remaining + ")"));
        }

        String now = Instant.now().toString();
        inv.setPaidAmount(round2(inv.getPaidAmount() + body.amount()));
        inv.setStatus(inv.getPaidAmount() >= inv.getTotalAmount() - 0.01 ? "PAID" : "PARTIAL");
        invoiceRepo.save(inv);

        recordSupplierLedger(userId, supplier, "PAYMENT",
                body.reference_no() != null && !body.reference_no().isBlank() ? body.reference_no() : inv.getInvoiceNumber(),
                0.0, round2(body.amount()), body.payment_mode(),
                body.notes() != null ? body.notes() : "Payment against " + inv.getInvoiceNumber(), now);

        return ResponseEntity.ok(inv);
    }

    @GetMapping("/returns")
    public List<PurchaseReturn> listReturns(@RequestHeader("X-User-Id") String userId) {
        return returnRepo.findByUserIdOrderByCreatedAtDesc(userId);
    }

    @PostMapping("/returns")
    @Transactional
    public ResponseEntity<?> createReturn(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "X-User-Role", required = false) String role,
            @RequestHeader(value = "X-User-Permissions", required = false) String perms,
            @Valid @RequestBody PurchaseReturnRequest body
    ) {
        if (!RbacGuard.hasPermission(role, perms, "inventory:edit")) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Missing inventory:edit permission"));
        }
        Supplier supplier = supplierRepo.findByIdAndUserId(body.supplier_id(), userId)
                .orElseThrow(() -> new IllegalArgumentException("Supplier not found"));
        Product prod = productRepo.findByIdAndUserId(body.product_id(), userId)
                .orElseThrow(() -> new IllegalArgumentException("Product not found"));

        String now = Instant.now().toString();
        double cost = body.unit_cost() != null ? body.unit_cost() : (prod.getCostPrice() != null ? prod.getCostPrice() : 0.0);
        double total = round2(cost * body.quantity());
        String retNo = "PRET-" + (returnRepo.findByUserIdOrderByCreatedAtDesc(userId).size() + 101);

        ledgerService.applyMovement(userId, prod, body.warehouse_id(), null, "PURCHASE_RETURN",
                -body.quantity(), cost, "PURCHASE_RETURN", retNo,
                body.reason() != null ? body.reason() : "Returned to " + supplier.getName());

        PurchaseReturn pr = new PurchaseReturn();
        pr.setId(UUID.randomUUID().toString());
        pr.setUserId(userId);
        pr.setReturnNumber(retNo);
        pr.setPoId(body.po_id());
        pr.setSupplierId(supplier.getId());
        pr.setSupplierName(supplier.getName());
        pr.setWarehouseId(body.warehouse_id());
        pr.setProductId(prod.getId());
        pr.setProductName(prod.getName());
        pr.setQuantity(body.quantity());
        pr.setUnitCost(round2(cost));
        pr.setTotalAmount(total);
        pr.setReason(body.reason());
        pr.setCreatedAt(now);
        returnRepo.save(pr);

        recordSupplierLedger(userId, supplier, "RETURN", retNo, 0.0, total, null,
                "Purchase Return: " + prod.getName() + " x" + body.quantity(), now);

        return ResponseEntity.status(HttpStatus.CREATED).body(pr);
    }

    private void recordSupplierLedger(
            String userId, Supplier supplier, String txType, String refNo,
            double creditAmt, double debitAmt, String paymentMode, String notes, String now
    ) {
        SupplierTransaction tx = new SupplierTransaction();
        tx.setId(UUID.randomUUID().toString());
        tx.setUserId(userId);
        tx.setSupplierId(supplier.getId());
        tx.setTxType(txType);
        tx.setReferenceNo(refNo);
        tx.setCreditAmount(round2(creditAmt));
        tx.setDebitAmount(round2(debitAmt));
        tx.setPaymentMode(paymentMode);
        tx.setNotes(notes);
        tx.setTxDate(now);
        tx.setCreatedAt(now);
        supplierTxRepo.save(tx);

        double curBal = supplier.getOutstandingBalance() != null ? supplier.getOutstandingBalance() : 0.0;
        supplier.setOutstandingBalance(round2(curBal + creditAmt - debitAmt));
        supplier.setUpdatedAt(now);
        supplierRepo.save(supplier);
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
