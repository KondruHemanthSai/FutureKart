package com.futurekart.inventory.controller;

import com.futurekart.inventory.entity.Category;
import com.futurekart.inventory.entity.Product;
import com.futurekart.inventory.repository.CategoryRepository;
import com.futurekart.inventory.repository.ProductRepository;
import com.futurekart.inventory.service.StockLedgerService;
import com.futurekart.inventory.service.InventoryOperationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
public class InventoryController {

    public record CategoryRequest(
            @NotBlank(message = "Category name is required") @Size(max = 120) String name,
            @Size(max = 1000) String description,
            String parent_id
    ) {}

    public record ProductRequest(
            @NotBlank(message = "Product name is required") @Size(max = 200) String name,
            @NotBlank(message = "SKU is required") @Size(max = 60)
            @Pattern(regexp = "^[A-Za-z0-9-_]+$", message = "SKU can only contain letters, numbers, hyphens, and underscores") String sku,
            @Size(max = 1000) String description,
            String category_id,
            String subcategory_id,
            @Pattern(regexp = "^$|product|service", message = "item_type must be product or service") String item_type,
            @Size(max = 30) String hsn_sac_code,
            String image_url,
            @Size(max = 30) String unit,
            @Size(max = 200) String supplier,
            @Min(value = 0, message = "Cost price cannot be negative") Double cost_price,
            @NotNull(message = "Selling price is required") @DecimalMin(value = "0.01", message = "Selling price must be at least 0.01") Double selling_price,
            @Min(value = 0, message = "Wholesale price cannot be negative") Double wholesale_price,
            @DecimalMin(value = "0.0") @DecimalMax(value = "100.0") Double tax_rate,
            Boolean tax_exempt,
            String variants_json,
            @Size(max = 24) String availability_status,
            @Size(max = 80) String barcode,
            @Min(value = 0, message = "Opening stock cannot be negative") Integer opening_stock,
            @Min(value = 0, message = "Stock quantity cannot be negative") Integer stock_quantity,
            @Min(value = 0, message = "Low stock threshold cannot be negative") Integer low_stock_threshold
    ) {}

    public record RestockRequest(
            @NotNull(message = "Quantity is required") @Min(value = 1, message = "Restock quantity must be at least 1") @Max(100000) Integer quantity
    ) {}

    public record DeductItemRequest(
            @NotBlank(message = "Product ID is required") String product_id,
            @NotNull(message = "Quantity is required") @Min(value = 1, message = "Quantity must be at least 1") @Max(1000) Integer quantity
    ) {}

    private final ProductRepository productRepo;
    private final CategoryRepository categoryRepo;
    private final StockLedgerService stockLedger;
    private final InventoryOperationService inventoryOperations;

    public InventoryController(ProductRepository productRepo, CategoryRepository categoryRepo) {
        this(productRepo, categoryRepo, null, null);
    }

    public InventoryController(ProductRepository productRepo, CategoryRepository categoryRepo, StockLedgerService stockLedger) {
        this(productRepo, categoryRepo, stockLedger, null);
    }

    @Autowired
    public InventoryController(ProductRepository productRepo, CategoryRepository categoryRepo, StockLedgerService stockLedger,
                               InventoryOperationService inventoryOperations) {
        this.productRepo = productRepo;
        this.categoryRepo = categoryRepo;
        this.stockLedger = stockLedger;
        this.inventoryOperations = inventoryOperations;
    }

    @GetMapping("/products/health")
    public Map<String, String> health() {
        return Map.of("status", "healthy", "service", "inventory-service");
    }

    private Map<String, Object> toProductDto(Product p, Map<String, String> categoryNames) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", p.getId());
        dto.put("name", p.getName());
        dto.put("sku", p.getSku());
        dto.put("description", p.getDescription());
        dto.put("category_id", p.getCategoryId());
        dto.put("subcategory_id", p.getSubcategoryId());
        dto.put("item_type", p.getItemType());
        dto.put("hsn_sac_code", p.getHsnSacCode());
        dto.put("image_url", p.getImageUrl());
        dto.put("unit", p.getUnit());
        dto.put("supplier", p.getSupplier());
        dto.put("cost_price", p.getCostPrice());
        dto.put("selling_price", p.getSellingPrice());
        dto.put("wholesale_price", p.getWholesalePrice());
        dto.put("tax_rate", p.getTaxRate());
        dto.put("tax_exempt", p.isTaxExempt());
        dto.put("variants_json", p.getVariantsJson());
        dto.put("availability_status", p.getAvailabilityStatus());
        dto.put("barcode", p.getBarcode() != null ? p.getBarcode() : ("FK-" + p.getSku().toUpperCase()));
        dto.put("opening_stock", p.getOpeningStock());
        dto.put("stock_quantity", p.getStockQuantity());
        dto.put("reserved_quantity", p.getReservedQuantity());
        dto.put("available_quantity", Math.max(0, (p.getStockQuantity() != null ? p.getStockQuantity() : 0)
                - (p.getReservedQuantity() != null ? p.getReservedQuantity() : 0)));
        dto.put("low_stock_threshold", p.getLowStockThreshold());
        dto.put("is_archived", p.isArchived());
        dto.put("user_id", p.getUserId());
        dto.put("created_at", p.getCreatedAt());
        dto.put("updated_at", p.getUpdatedAt());
        String catName = p.getCategoryId() != null ? categoryNames.get(p.getCategoryId()) : null;
        String subName = p.getSubcategoryId() != null ? categoryNames.get(p.getSubcategoryId()) : null;
        dto.put("categories", catName != null ? Map.of("name", catName) : null);
        dto.put("subcategory_name", subName);
        return dto;
    }

    @GetMapping("/categories")
    public List<Category> listCategories(@RequestHeader("X-User-Id") String userId) {
        return categoryRepo.findByUserIdOrderByNameAsc(userId);
    }

    @PostMapping("/categories")
    @Transactional
    public ResponseEntity<?> createCategory(
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody CategoryRequest body) {
        try {
            Category cat = new Category();
            cat.setId(UUID.randomUUID().toString());
            cat.setName(body.name().trim());
            cat.setDescription(body.description());
            cat.setParentId(body.parent_id() != null && !body.parent_id().isBlank() ? body.parent_id().trim() : null);
            cat.setUserId(userId);
            cat.setCreatedAt(Instant.now().toString());
            return ResponseEntity.status(HttpStatus.CREATED).body(categoryRepo.save(cat));
        } catch (DataIntegrityViolationException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "A category with this name already exists"));
        }
    }

    @DeleteMapping("/categories/{id}")
    @Transactional
    public ResponseEntity<?> deleteCategory(
            @RequestHeader("X-User-Id") String userId,
            @PathVariable String id) {
        return categoryRepo.findById(id)
                .filter(c -> userId.equals(c.getUserId()))
                .<ResponseEntity<?>>map(c -> {
                    categoryRepo.delete(c);
                    return ResponseEntity.ok(Map.of("deleted", true));
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/products")
    public List<Map<String, Object>> listProducts(
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "archived", required = false, defaultValue = "false") boolean includeArchived,
            @RequestParam(value = "itemType", required = false) String itemType
    ) {
        Map<String, String> catNames = categoryRepo.findByUserIdOrderByNameAsc(userId).stream()
                .collect(Collectors.toMap(Category::getId, Category::getName, (a, b) -> a));
        return productRepo.findByUserIdOrderByNameAsc(userId).stream()
                .filter(p -> includeArchived || !p.isArchived())
                .filter(p -> itemType == null || itemType.isBlank() || "all".equalsIgnoreCase(itemType) || itemType.equalsIgnoreCase(p.getItemType()))
                .map(p -> toProductDto(p, catNames))
                .toList();
    }

    @PostMapping("/products")
    @Transactional
    public ResponseEntity<?> createProduct(
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody ProductRequest body) {
        String now = Instant.now().toString();
        Product payload = buildProduct(new Product(), body, userId, now, true);

        try {
            Product saved = productRepo.save(payload);
            if (stockLedger != null && saved.getOpeningStock() != null && saved.getOpeningStock() > 0 && !"service".equalsIgnoreCase(saved.getItemType())) {
                stockLedger.applyMovement(userId, saved, null, null, "OPENING", 0, saved.getCostPrice(),
                        "PRODUCT", saved.getSku(), "Opening stock balance: " + saved.getOpeningStock());
            }
            Map<String, String> catNames = categoryRepo.findByUserIdOrderByNameAsc(userId).stream()
                    .collect(Collectors.toMap(Category::getId, Category::getName, (a, b) -> a));
            return ResponseEntity.status(HttpStatus.CREATED).body(toProductDto(saved, catNames));
        } catch (DataIntegrityViolationException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "A product with SKU '" + payload.getSku() + "' already exists"));
        }
    }

    @PostMapping("/products/bulk-import")
    @Transactional
    public ResponseEntity<?> bulkImportProducts(
            @RequestHeader("X-User-Id") String userId,
            @Valid @RequestBody List<@Valid ProductRequest> rows
    ) {
        if (rows == null || rows.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Import list cannot be empty"));
        }
        String now = Instant.now().toString();
        List<Map<String, Object>> imported = new ArrayList<>();
        List<Map<String, String>> skipped = new ArrayList<>();
        Map<String, String> catNames = categoryRepo.findByUserIdOrderByNameAsc(userId).stream()
                .collect(Collectors.toMap(Category::getId, Category::getName, (a, b) -> a));

        for (ProductRequest req : rows) {
            try {
                Product p = buildProduct(new Product(), req, userId, now, true);
                Product saved = productRepo.save(p);
                imported.add(toProductDto(saved, catNames));
            } catch (DataIntegrityViolationException ex) {
                skipped.add(Map.of("sku", req.sku(), "reason", "Duplicate SKU"));
            }
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "imported_count", imported.size(),
                "skipped_count", skipped.size(),
                "skipped", skipped,
                "products", imported
        ));
    }

    @PutMapping("/products/{id}")
    @Transactional
    public ResponseEntity<?> updateProduct(
            @RequestHeader("X-User-Id") String userId,
            @PathVariable String id,
            @Valid @RequestBody ProductRequest updates) {
        Optional<Product> opt = productRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        Product existing = buildProduct(opt.get(), updates, userId, Instant.now().toString(), false);

        try {
            Product saved = productRepo.save(existing);
            Map<String, String> catNames = categoryRepo.findByUserIdOrderByNameAsc(userId).stream()
                    .collect(Collectors.toMap(Category::getId, Category::getName, (a, b) -> a));
            return ResponseEntity.ok(toProductDto(saved, catNames));
        } catch (DataIntegrityViolationException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "A product with SKU '" + existing.getSku() + "' already exists"));
        }
    }

    @PatchMapping("/products/{id}/archive")
    @Transactional
    public ResponseEntity<?> archiveProduct(
            @RequestHeader("X-User-Id") String userId,
            @PathVariable String id,
            @RequestBody Map<String, Boolean> body) {
        Optional<Product> opt = productRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();
        Product p = opt.get();
        p.setArchived(Boolean.TRUE.equals(body.get("is_archived")));
        p.setUpdatedAt(Instant.now().toString());
        Product saved = productRepo.save(p);
        Map<String, String> catNames = categoryRepo.findByUserIdOrderByNameAsc(userId).stream()
                .collect(Collectors.toMap(Category::getId, Category::getName, (a, b) -> a));
        return ResponseEntity.ok(toProductDto(saved, catNames));
    }

    @DeleteMapping("/products/{id}")
    @Transactional
    public ResponseEntity<?> deleteProduct(
            @RequestHeader("X-User-Id") String userId,
            @PathVariable String id) {
        Optional<Product> opt = productRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        productRepo.delete(opt.get());
        return ResponseEntity.ok(Map.of("deleted", true));
    }

    @PostMapping("/products/{id}/restock")
    @Transactional
    public ResponseEntity<?> restockProduct(
            @RequestHeader("X-User-Id") String userId,
            @PathVariable String id,
            @Valid @RequestBody RestockRequest body) {
        Optional<Product> opt = productRepo.findByIdAndUserId(id, userId);
        if (opt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        Product product = opt.get();
        if (stockLedger != null) {
            stockLedger.applyMovement(userId, product, null, null, "STOCK_IN", body.quantity(),
                    product.getCostPrice(), "RESTOCK", "QUICK-" + product.getSku(), "Quick restock from inventory");
        } else {
            product.setStockQuantity(product.getStockQuantity() + body.quantity());
            product.setUpdatedAt(Instant.now().toString());
            productRepo.save(product);
        }
        Map<String, String> catNames = categoryRepo.findByUserIdOrderByNameAsc(userId).stream()
                .collect(Collectors.toMap(Category::getId, Category::getName, (a, b) -> a));
        return ResponseEntity.ok(toProductDto(product, catNames));
    }

    @PostMapping("/products/deduct-stock")
    public ResponseEntity<?> deductStock(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody List<@Valid DeductItemRequest> items) {
        if (inventoryOperations != null) {
            try {
                String key = idempotencyKey != null ? idempotencyKey : "legacy-" + UUID.randomUUID();
                List<Map<String, Object>> result = inventoryOperations.deduct(userId, key, items);
                return ResponseEntity.ok(result);
            } catch (InventoryOperationService.IdempotencyKeyConflictException ex) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", ex.getMessage()));
            }
        }
        if (items == null || items.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Items cannot be empty"));
        }
        List<Map<String, Object>> verifiedItems = new ArrayList<>();
        for (DeductItemRequest item : items) {
            Product product = productRepo.findByIdAndUserId(item.product_id(), userId)
                    .orElseThrow(() -> new IllegalArgumentException("Product not found: " + item.product_id()));

            boolean isService = "service".equalsIgnoreCase(product.getItemType());
            if (!isService) {
                int current = product.getStockQuantity() != null ? product.getStockQuantity() : 0;
                int reserved = product.getReservedQuantity() != null ? product.getReservedQuantity() : 0;
                int available = current - reserved;
                if (available < item.quantity()) {
                    throw new IllegalArgumentException(
                            "Insufficient available stock for " + product.getName() + ". Available: " + Math.max(0, available)
                    );
                }
                if (stockLedger != null) {
                    stockLedger.applyMovement(userId, product, null, null, "SALE", -item.quantity(),
                            product.getCostPrice(), "ORDER", "POS-SALE", "POS / Sales Order deduction");
                } else {
                    product.setStockQuantity(current - item.quantity());
                    product.setUpdatedAt(Instant.now().toString());
                    productRepo.save(product);
                }
            }

            verifiedItems.add(Map.of(
                    "product_id", product.getId(),
                    "product_name", product.getName(),
                    "item_type", product.getItemType() != null ? product.getItemType() : "product",
                    "quantity", item.quantity(),
                    "unit_price", product.getSellingPrice(),
                    "hsn_sac_code", product.getHsnSacCode() != null ? product.getHsnSacCode() : "",
                    "tax_exempt", product.isTaxExempt(),
                    "tax_rate", product.isTaxExempt() ? 0.0 : (product.getTaxRate() != null ? product.getTaxRate() : 5.0)
            ));
        }
        return ResponseEntity.ok(verifiedItems);
    }

    @PostMapping("/products/restore-stock")
    public ResponseEntity<?> restoreStock(
            @RequestHeader("X-User-Id") String userId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody List<@Valid DeductItemRequest> items) {
        if (inventoryOperations != null) {
            try {
                String key = idempotencyKey != null ? idempotencyKey : "legacy-" + UUID.randomUUID();
                return ResponseEntity.ok(inventoryOperations.restore(userId, key, items));
            } catch (InventoryOperationService.IdempotencyKeyConflictException ex) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", ex.getMessage()));
            }
        }
        if (items == null || items.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Items cannot be empty"));
        }
        for (DeductItemRequest item : items) {
            productRepo.findByIdAndUserId(item.product_id(), userId).ifPresent(product -> {
                if (!"service".equalsIgnoreCase(product.getItemType())) {
                    if (stockLedger != null) {
                        stockLedger.applyMovement(userId, product, null, null, "STOCK_IN", item.quantity(),
                                product.getCostPrice(), "ORDER_CANCEL", "CANCEL-RESTORE", "Restored stock from cancelled order");
                    } else {
                        product.setStockQuantity((product.getStockQuantity() != null ? product.getStockQuantity() : 0) + item.quantity());
                        product.setUpdatedAt(Instant.now().toString());
                        productRepo.save(product);
                    }
                }
            });
        }
        return ResponseEntity.ok(Map.of("restored", true));
    }

    private Product buildProduct(Product p, ProductRequest body, String userId, String now, boolean isCreate) {
        if (isCreate) {
            p.setId(UUID.randomUUID().toString());
            p.setUserId(userId);
            p.setCreatedAt(now);
            p.setReservedQuantity(0);
            p.setArchived(false);
        }
        p.setName(body.name().trim());
        p.setSku(body.sku().trim());
        p.setDescription(body.description());
        p.setCategoryId(body.category_id() != null && !body.category_id().isBlank() ? body.category_id() : null);
        p.setSubcategoryId(body.subcategory_id() != null && !body.subcategory_id().isBlank() ? body.subcategory_id() : null);
        String itemType = body.item_type() != null && !body.item_type().isBlank() ? body.item_type() : "product";
        p.setItemType(itemType);
        p.setHsnSacCode(body.hsn_sac_code() != null && !body.hsn_sac_code().isBlank() ? body.hsn_sac_code().trim() : null);
        p.setImageUrl(body.image_url());
        p.setUnit(body.unit() != null && !body.unit().isBlank() ? body.unit().trim() : ("service".equals(itemType) ? "service" : "pcs"));
        p.setSupplier(body.supplier());
        p.setCostPrice(body.cost_price() != null ? body.cost_price() : 0.0);
        p.setSellingPrice(body.selling_price());
        p.setWholesalePrice(body.wholesale_price() != null ? body.wholesale_price() : 0.0);
        p.setTaxExempt(Boolean.TRUE.equals(body.tax_exempt()));
        p.setTaxRate(Boolean.TRUE.equals(body.tax_exempt()) ? 0.0 : (body.tax_rate() != null ? body.tax_rate() : 5.0));
        p.setVariantsJson(body.variants_json());
        p.setBarcode(body.barcode() != null && !body.barcode().isBlank()
                ? body.barcode().trim().toUpperCase()
                : "FK-" + body.sku().trim().toUpperCase());

        int stock = "service".equals(itemType) ? 0 : (body.stock_quantity() != null ? body.stock_quantity() : 0);
        if (isCreate) {
            int opening = "service".equals(itemType) ? 0 : (body.opening_stock() != null ? body.opening_stock() : stock);
            p.setOpeningStock(opening);
            p.setStockQuantity(stock > 0 ? stock : opening);
        } else {
            p.setStockQuantity(stock);
        }
        p.setLowStockThreshold(body.low_stock_threshold() != null ? body.low_stock_threshold() : 10);

        if (body.availability_status() != null && !body.availability_status().isBlank()) {
            p.setAvailabilityStatus(body.availability_status());
        } else if ("service".equals(itemType) || p.getStockQuantity() > 0) {
            p.setAvailabilityStatus("available");
        } else {
            p.setAvailabilityStatus("out_of_stock");
        }
        p.setUpdatedAt(now);
        return p;
    }
}
