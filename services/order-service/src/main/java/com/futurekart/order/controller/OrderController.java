package com.futurekart.order.controller;

import com.futurekart.order.entity.Invoice;
import com.futurekart.order.entity.Order;
import com.futurekart.order.entity.OrderItem;
import com.futurekart.order.repository.OrderItemRepository;
import com.futurekart.order.repository.OrderRepository;
import com.futurekart.order.service.BillingSupportService;
import com.futurekart.order.service.GstCalculationService;
import jakarta.mail.internet.MimeMessage;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    public record OrderItemRequest(
            @NotBlank(message = "Product ID is required") String product_id,
            String product_name,
            @NotNull(message = "Quantity is required") @Min(value = 1, message = "Quantity must be at least 1") @Max(1000) Integer quantity,
            Double unit_price,
            @DecimalMin("0.0") Double discount_amount
    ) {}

    public record CreateOrderRequest(
            @NotEmpty(message = "Order items cannot be empty") @Valid List<OrderItemRequest> items,
            @Size(max = 50, message = "Reference cannot exceed 50 characters") String table_number,
            @Size(max = 36) String customer_id,
            @Size(max = 200) String customer_name,
            String shipping_address,
            @DecimalMin("0.0") Double discount_amount,
            String status,
            String notes
    ) {}

    public record FulfillLineInput(
            @NotBlank String order_item_id,
            @NotNull @Min(1) Integer fulfill_qty
    ) {}

    public record SendEmailRequest(
            @NotBlank(message = "Recipient email is required") @Email(message = "Invalid email address") String to,
            @NotBlank(message = "Subject is required") String subject,
            String html,
            String text
    ) {}

    private final OrderRepository orderRepo;
    private final OrderItemRepository itemRepo;
    private final RestClient restClient;
    private final GstCalculationService gstCalc;
    private final BillingSupportService billingSupport;
    private final JavaMailSender mailSender;

    @Value("${spring.mail.username:}")
    private String mailUsername;

    public OrderController(
            OrderRepository orderRepo,
            OrderItemRepository itemRepo,
            RestClient.Builder restClientBuilder,
            GstCalculationService gstCalc,
            BillingSupportService billingSupport,
            @Autowired(required = false) JavaMailSender mailSender) {
        this.orderRepo = orderRepo;
        this.itemRepo = itemRepo;
        this.restClient = restClientBuilder.baseUrl("http://inventory-service").build();
        this.gstCalc = gstCalc;
        this.billingSupport = billingSupport;
        this.mailSender = mailSender;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "healthy", "service", "order-service");
    }

    @GetMapping
    public List<Map<String, Object>> listOrders(
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "status", required = false) String statusFilter
    ) {
        List<Order> orders = orderRepo.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .filter(o -> statusFilter == null || statusFilter.isBlank() || "all".equalsIgnoreCase(statusFilter)
                        || statusFilter.equalsIgnoreCase(o.getStatus()))
                .toList();
        if (orders.isEmpty()) return List.of();

        List<String> orderIds = orders.stream().map(Order::getId).toList();
        Map<String, List<OrderItem>> itemsByOrder = itemRepo.findByOrderIdIn(orderIds).stream()
                .collect(Collectors.groupingBy(OrderItem::getOrderId));

        return orders.stream().map(o -> toOrderDto(o, itemsByOrder.getOrDefault(o.getId(), List.of()))).toList();
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> createOrder(
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody CreateOrderRequest body) {
        billingSupport.requireOwnedCustomer(userId, body.customer_id());
        List<Map<String, Object>> verifiedItems;
        try {
            verifiedItems = deductFromInventory(userId, body.items());
        } catch (InventoryCallException ex) {
            return ResponseEntity.status(ex.status).contentType(MediaType.APPLICATION_JSON).body(ex.body);
        }

        String now = Instant.now().toString();
        String orderId = UUID.randomUUID().toString();
        String status = normalizeOrderStatus(body.status());
        boolean isCompleted = "completed".equalsIgnoreCase(status);

        Order order = new Order();
        order.setId(orderId);
        order.setOrderNumber(orderRepo.findMaxOrderNumber() + 1);
        if (body.table_number() != null && !body.table_number().isBlank()) {
            order.setTableNumber(body.table_number().trim());
        }
        order.setCustomerId(body.customer_id() != null && !body.customer_id().isBlank() ? body.customer_id().trim() : null);
        order.setCustomerName(body.customer_name() != null && !body.customer_name().isBlank() ? body.customer_name().trim() : "Walk-in Customer");
        order.setShippingAddress(body.shipping_address());
        order.setOrderSource(body.status() != null && !body.status().equalsIgnoreCase("completed") ? "SALES_ORDER" : "POS");
        order.setNotes(body.notes());
        order.setStatus(status);
        order.setUserId(userId);
        order.setCreatedAt(now);
        order.setCompletedAt(isCompleted ? now : null);
        order.setStatusHistoryJson("[{\"status\":\"" + status + "\",\"at\":\"" + now + "\"}]");

        List<OrderItem> savedItems = computeAndSaveOrderItems(order, body, verifiedItems, isCompleted, now);
        return ResponseEntity.status(HttpStatus.CREATED).body(toOrderDto(order, savedItems));
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<?> updateOrder(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody CreateOrderRequest body
    ) {
        billingSupport.requireOwnedCustomer(userId, body.customer_id());
        Order order = orderRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Order not found"));
        if ("completed".equalsIgnoreCase(order.getStatus()) || "cancelled".equalsIgnoreCase(order.getStatus())) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "Completed or cancelled orders cannot be edited"));
        }

        List<OrderItem> existingItems = itemRepo.findByOrderId(id);
        List<Map<String, Object>> verifiedItems;
        try {
            // Validate and deduct the replacement stock before changing the saved order.
            // A returned 4xx/503 response from inventory otherwise commits the deletes below.
            verifiedItems = deductFromInventory(userId, body.items());
        } catch (InventoryCallException ex) {
            return ResponseEntity.status(ex.status).contentType(MediaType.APPLICATION_JSON).body(ex.body);
        }

        try {
            restoreToInventory(userId, existingItems);
        } catch (InventoryCallException ex) {
            return ResponseEntity.status(ex.status).contentType(MediaType.APPLICATION_JSON).body(ex.body);
        }
        itemRepo.deleteByOrderId(id);

        order.setCustomerId(body.customer_id());
        order.setCustomerName(body.customer_name() != null && !body.customer_name().isBlank() ? body.customer_name().trim() : order.getCustomerName());
        order.setShippingAddress(body.shipping_address());
        order.setNotes(body.notes());
        String now = Instant.now().toString();
        order.setStatusHistoryJson(appendHistory(order.getStatusHistoryJson(), order.getStatus(), now, "Order edited"));

        List<OrderItem> savedItems = computeAndSaveOrderItems(order, body, verifiedItems, false, now);
        return ResponseEntity.ok(toOrderDto(order, savedItems));
    }

    @PostMapping("/{id}/confirm")
    @Transactional
    public ResponseEntity<?> confirmOrder(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        Order order = orderRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Order not found"));
        if ("cancelled".equalsIgnoreCase(order.getStatus()) || "completed".equalsIgnoreCase(order.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Cannot confirm order in status " + order.getStatus()));
        }
        String now = Instant.now().toString();
        order.setStatus("CONFIRMED");
        order.setStatusHistoryJson(appendHistory(order.getStatusHistoryJson(), "CONFIRMED", now, "Order confirmed"));
        orderRepo.save(order);
        billingSupport.emitNotification(
                userId,
                "ORDER_CONFIRMED",
                "IN_APP",
                order.getCustomerName(),
                "Order Confirmed: #" + order.getOrderNumber(),
                "Sales order #" + order.getOrderNumber() + " for ₹" + order.getTotal() + " has been confirmed.",
                "ORDER",
                order.getId()
        );
        return ResponseEntity.ok(toOrderDto(order, itemRepo.findByOrderId(id)));
    }

    @PostMapping("/{id}/fulfill")
    @Transactional
    public ResponseEntity<?> fulfillOrder(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody List<@Valid FulfillLineInput> lines
    ) {
        Order order = orderRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Order not found"));
        if ("cancelled".equalsIgnoreCase(order.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Cancelled orders cannot be fulfilled"));
        }

        List<OrderItem> items = itemRepo.findByOrderId(id);
        Map<String, OrderItem> byId = items.stream().collect(Collectors.toMap(OrderItem::getId, i -> i));

        for (FulfillLineInput line : lines) {
            OrderItem oi = byId.get(line.order_item_id());
            if (oi == null) throw new IllegalArgumentException("Order item not found: " + line.order_item_id());
            int remaining = oi.getQuantity() - (oi.getFulfilledQty() != null ? oi.getFulfilledQty() : 0);
            if (line.fulfill_qty() > remaining) {
                throw new IllegalArgumentException("Cannot fulfill " + line.fulfill_qty() + " for " + oi.getProductName() + " (remaining: " + remaining + ")");
            }
            oi.setFulfilledQty((oi.getFulfilledQty() != null ? oi.getFulfilledQty() : 0) + line.fulfill_qty());
            itemRepo.save(oi);
        }

        boolean allFulfilled = items.stream().allMatch(i -> (i.getFulfilledQty() != null ? i.getFulfilledQty() : 0) >= i.getQuantity());
        String now = Instant.now().toString();
        order.setStatus(allFulfilled ? "completed" : "PARTIAL");
        if (allFulfilled) order.setCompletedAt(now);
        order.setStatusHistoryJson(appendHistory(order.getStatusHistoryJson(), order.getStatus(), now, "Fulfilment recorded"));
        orderRepo.save(order);
        return ResponseEntity.ok(toOrderDto(order, items));
    }

    @PostMapping("/{id}/cancel")
    @Transactional
    public ResponseEntity<?> cancelOrder(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestBody(required = false) Map<String, String> body
    ) {
        Order order = orderRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Order not found"));
        if ("cancelled".equalsIgnoreCase(order.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Order is already cancelled"));
        }

        List<OrderItem> items = itemRepo.findByOrderId(id);
        try {
            restoreToInventory(userId, items);
        } catch (InventoryCallException ex) {
            return ResponseEntity.status(ex.status).contentType(MediaType.APPLICATION_JSON).body(ex.body);
        }

        String now = Instant.now().toString();
        String reason = body != null && body.get("reason") != null ? body.get("reason") : "Cancelled by user";
        order.setStatus("cancelled");
        order.setStatusHistoryJson(appendHistory(order.getStatusHistoryJson(), "cancelled", now, reason));
        orderRepo.save(order);
        return ResponseEntity.ok(toOrderDto(order, items));
    }

    @PostMapping("/{id}/convert-invoice")
    @Transactional
    public ResponseEntity<?> convertToInvoice(
            @PathVariable String id,
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "finalize", defaultValue = "true") boolean finalize
    ) {
        Order order = orderRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Order not found"));
        if ("cancelled".equalsIgnoreCase(order.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Cancelled order cannot be invoiced"));
        }
        List<OrderItem> items = itemRepo.findByOrderId(id);
        List<GstCalculationService.LineInput> lineInputs = items.stream().map(oi -> new GstCalculationService.LineInput(
                oi.getProductId(), oi.getProductName(), null, oi.getQuantity(), oi.getUnitPrice(),
                "FLAT", oi.getDiscountAmount() != null ? oi.getDiscountAmount() : 0.0,
                oi.getTaxRate() != null ? oi.getTaxRate() : 5.0, false
        )).toList();

        GstCalculationService.InvoiceSpec spec = new GstCalculationService.InvoiceSpec(
                "SALES", null, order.getId(), order.getQuotationId(), order.getCustomerId(), order.getCustomerName(),
                null, order.getShippingAddress(), order.getShippingAddress(), null, "INTRA_STATE", "EXCLUSIVE",
                order.getDiscountAmount() != null ? order.getDiscountAmount() : 0.0,
                0.0, 0.0, true, null, null, "Due on Receipt", null,
                "Generated from Sales Order #" + order.getOrderNumber(), finalize, lineInputs
        );

        Map<String, Object> created = gstCalc.createInvoice(userId, spec);
        Invoice inv = (Invoice) created.get("invoice");
        order.setInvoiceId(inv.getId());
        order.setStatusHistoryJson(appendHistory(order.getStatusHistoryJson(), order.getStatus(), Instant.now().toString(),
                "Converted to Invoice " + inv.getInvoiceNumber()));
        orderRepo.save(order);

        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/{id}/convert-shipment")
    @Transactional
    public ResponseEntity<?> convertToShipment(@PathVariable String id, @RequestHeader("X-User-Id") String userId) {
        Order order = orderRepo.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new IllegalArgumentException("Order not found"));
        if ("cancelled".equalsIgnoreCase(order.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Cancelled order cannot be shipped"));
        }
        order.setShipmentStatus("READY_FOR_DISPATCH");
        order.setStatusHistoryJson(appendHistory(order.getStatusHistoryJson(), order.getStatus(), Instant.now().toString(),
                "Queued for shipment dispatch"));
        orderRepo.save(order);
        return ResponseEntity.ok(Map.of("order", order, "shipment_status", order.getShipmentStatus()));
    }

    @PostMapping("/send-email")
    public ResponseEntity<?> sendEmail(@Valid @RequestBody SendEmailRequest body) {
        if (mailSender == null || mailUsername == null || mailUsername.isBlank()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "Order email is unavailable. Configure the SMTP provider first."));
        }

        try {
            MimeMessage msg = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(msg, true, "UTF-8");
            helper.setFrom(mailUsername);
            helper.setTo(body.to());
            helper.setSubject(body.subject());
            helper.setText(body.text() != null ? body.text() : "", body.html() != null ? body.html() : "");
            mailSender.send(msg);
            return ResponseEntity.ok(Map.of("status", "sent", "to", body.to()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", e.getMessage()));
        }
    }

    private List<Map<String, Object>> deductFromInventory(String userId, List<OrderItemRequest> items) {
        List<Map<String, Object>> stockRequests = items.stream().map(item -> Map.<String, Object>of(
                "product_id", item.product_id(),
                "quantity", item.quantity()
        )).toList();

        try {
            List<Map<String, Object>> res = restClient.post()
                    .uri("/api/products/deduct-stock")
                    .header("X-User-Id", userId)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(stockRequests)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            if (res == null || res.isEmpty()) {
                throw new InventoryCallException(HttpStatus.BAD_REQUEST.value(), "{\"error\":\"No verified order items\"}");
            }
            return res;
        } catch (HttpClientErrorException ex) {
            throw new InventoryCallException(ex.getStatusCode().value(), ex.getResponseBodyAsString());
        } catch (RestClientException ex) {
            throw new InventoryCallException(HttpStatus.SERVICE_UNAVAILABLE.value(),
                    "{\"error\":\"Inventory service is temporarily unavailable\"}");
        }
    }

    private void restoreToInventory(String userId, List<OrderItem> existingItems) {
        List<Map<String, Object>> restoreReqs = existingItems.stream()
                .filter(i -> i.getProductId() != null && !i.getProductId().isBlank())
                .map(i -> Map.<String, Object>of("product_id", i.getProductId(), "quantity", i.getQuantity()))
                .toList();
        if (restoreReqs.isEmpty()) return;
        try {
            restClient.post()
                    .uri("/api/products/restore-stock")
                    .header("X-User-Id", userId)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(restoreReqs)
                    .retrieve()
                    .toBodilessEntity();
        } catch (HttpClientErrorException ex) {
            throw new InventoryCallException(ex.getStatusCode().value(), ex.getResponseBodyAsString());
        } catch (RestClientException ex) {
            throw new InventoryCallException(HttpStatus.SERVICE_UNAVAILABLE.value(),
                    "{\"error\":\"Inventory restore could not be confirmed. The order was not changed; retry after checking stock.\"}");
        }
    }

    private List<OrderItem> computeAndSaveOrderItems(
            Order order, CreateOrderRequest body, List<Map<String, Object>> verifiedItems, boolean isCompleted, String now
    ) {
        double subtotal = 0.0;
        double totalTax = 0.0;
        List<OrderItem> savedItems = new ArrayList<>();

        for (int idx = 0; idx < verifiedItems.size(); idx++) {
            Map<String, Object> vi = verifiedItems.get(idx);
            OrderItemRequest reqLine = idx < body.items().size() ? body.items().get(idx) : null;
            int qty = ((Number) vi.get("quantity")).intValue();
            double unitPrice = ((Number) vi.get("unit_price")).doubleValue();
            double taxRate = vi.get("tax_rate") instanceof Number n ? n.doubleValue() : 5.0;
            double itemDisc = reqLine != null && reqLine.discount_amount() != null
                    ? Math.min(unitPrice * qty, Math.max(0.0, reqLine.discount_amount()))
                    : 0.0;

            double netLine = BillingSupportService.round2((unitPrice * qty) - itemDisc);
            double lineTax = BillingSupportService.round2(netLine * (taxRate / 100.0));
            subtotal += netLine;
            totalTax += lineTax;

            OrderItem oi = new OrderItem();
            oi.setId(UUID.randomUUID().toString());
            oi.setOrderId(order.getId());
            oi.setProductId(String.valueOf(vi.get("product_id")));
            oi.setProductName(String.valueOf(vi.get("product_name")));
            oi.setQuantity(qty);
            oi.setFulfilledQty(isCompleted ? qty : 0);
            oi.setUnitPrice(BillingSupportService.round2(unitPrice));
            oi.setDiscountAmount(BillingSupportService.round2(itemDisc));
            oi.setTaxRate(taxRate);
            oi.setTaxAmount(lineTax);
            oi.setTotalPrice(BillingSupportService.round2(netLine + lineTax));
            oi.setCreatedAt(now);
            savedItems.add(oi);
        }

        double orderDisc = BillingSupportService.round2(body.discount_amount() != null
                ? Math.min(subtotal, Math.max(0.0, body.discount_amount())) : 0.0);
        order.setDiscountAmount(orderDisc);
        order.setSubtotal(BillingSupportService.round2(subtotal));
        order.setTax(BillingSupportService.round2(totalTax));
        order.setTotal(BillingSupportService.round2(Math.max(0.0, subtotal - orderDisc + totalTax)));
        orderRepo.save(order);
        itemRepo.saveAll(savedItems);
        return savedItems;
    }

    private Map<String, Object> toOrderDto(Order o, List<OrderItem> items) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", o.getId());
        dto.put("order_number", o.getOrderNumber());
        dto.put("table_number", o.getTableNumber());
        dto.put("customer_id", o.getCustomerId());
        dto.put("customer_name", o.getCustomerName());
        dto.put("shipping_address", o.getShippingAddress());
        dto.put("subtotal", o.getSubtotal());
        dto.put("discount_amount", o.getDiscountAmount());
        dto.put("tax", o.getTax());
        dto.put("total", o.getTotal());
        dto.put("status", o.getStatus());
        dto.put("order_source", o.getOrderSource());
        dto.put("quotation_id", o.getQuotationId());
        dto.put("invoice_id", o.getInvoiceId());
        dto.put("shipment_status", o.getShipmentStatus());
        dto.put("notes", o.getNotes());
        dto.put("status_history_json", o.getStatusHistoryJson());
        dto.put("user_id", o.getUserId());
        dto.put("created_at", o.getCreatedAt());
        dto.put("completed_at", o.getCompletedAt());
        dto.put("items", items);
        return dto;
    }

    private String normalizeOrderStatus(String raw) {
        if (raw == null || raw.isBlank()) return "completed";
        if ("PENDING".equalsIgnoreCase(raw)) return "PENDING";
        if ("CONFIRMED".equalsIgnoreCase(raw)) return "CONFIRMED";
        return "completed";
    }

    private String appendHistory(String existing, String status, String at, String note) {
        String entry = "{\"status\":\"" + status + "\",\"at\":\"" + at + "\",\"note\":\"" + note.replace("\"", "'") + "\"}";
        if (existing == null || existing.isBlank() || !existing.endsWith("]")) {
            return "[" + entry + "]";
        }
        return existing.substring(0, existing.length() - 1) + "," + entry + "]";
    }

    private static class InventoryCallException extends RuntimeException {
        final int status;
        final String body;
        InventoryCallException(int status, String body) {
            this.status = status;
            this.body = body;
        }
    }
}
