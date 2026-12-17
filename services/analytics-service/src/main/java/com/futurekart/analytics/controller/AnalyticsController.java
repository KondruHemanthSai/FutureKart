package com.futurekart.analytics.controller;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.time.temporal.IsoFields;
import java.util.*;

@RestController
@RequestMapping("/api/analytics")
public class AnalyticsController {

    private final JdbcTemplate jdbc;
    private final RestClient mlClient;

    public AnalyticsController(
            JdbcTemplate jdbc,
            @Value("${ml.service-url:http://127.0.0.1:5002}") String mlServiceUrl) {
        this.jdbc = jdbc;
        this.mlClient = RestClient.builder().baseUrl(mlServiceUrl).build();
    }

    private List<Map<String, Object>> fetchUserProducts(String userId) {
        return jdbc.queryForList(
                """
                SELECT p.id, p.name, p.sku, p.cost_price, p.selling_price,
                       p.stock_quantity, p.low_stock_threshold,
                       COALESCE(c.name, 'Uncategorized') AS category_name
                FROM products p
                LEFT JOIN categories c ON p.category_id = c.id
                WHERE p.user_id = ?
                ORDER BY p.stock_quantity ASC
                """,
                userId
        );
    }

    private List<Map<String, Object>> fetchCompletedOrders(String userId) {
        return jdbc.queryForList(
                "SELECT id, total, created_at FROM orders WHERE user_id = ? AND status = 'completed' ORDER BY created_at DESC",
                userId
        );
    }

    private List<Map<String, Object>> fetchOrderItemsSince(String userId, String sinceIso) {
        return jdbc.queryForList(
                """
                SELECT oi.product_id, oi.product_name, oi.quantity, oi.unit_price, oi.total_price, o.created_at
                FROM order_items oi
                JOIN orders o ON oi.order_id = o.id
                WHERE o.user_id = ? AND o.status = 'completed' AND o.created_at >= ?
                """,
                userId, sinceIso
        );
    }

    private Instant parseInstantSafe(Object raw) {
        if (raw == null) return null;
        String text = String.valueOf(raw).trim();
        try {
            return Instant.parse(text);
        } catch (Exception e) {
            try {
                return OffsetDateTime.parse(text).toInstant();
            } catch (Exception ignored) {
                try {
                    return LocalDateTime.parse(text.replace(" ", "T")).toInstant(ZoneOffset.UTC);
                } catch (Exception ignored2) {
                    return null;
                }
            }
        }
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "healthy", "service", "analytics-service");
    }

    @GetMapping("/dashboard")
    public Map<String, Object> getDashboard(@RequestHeader("X-User-Id") String userId) {
        Instant now = Instant.now();
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        Instant startOfMonth = today.withDayOfMonth(1).atStartOfDay().toInstant(ZoneOffset.UTC);
        Instant last7Days = now.minus(7, ChronoUnit.DAYS);
        Instant last30Days = now.minus(30, ChronoUnit.DAYS);

        List<Map<String, Object>> products = fetchUserProducts(userId);
        List<Map<String, Object>> orders = fetchCompletedOrders(userId);
        List<Map<String, Object>> items30d = fetchOrderItemsSince(userId, last30Days.toString());

        double totalRevenue = 0;
        int completedOrders = 0;
        Map<String, Double> dailyRevenue = new LinkedHashMap<>();
        Map<String, Integer> dailyOrders = new LinkedHashMap<>();
        DateTimeFormatter dayFmt = DateTimeFormatter.ofPattern("MMM d").withZone(ZoneOffset.UTC);

        // Iterate chronologically for charts
        List<Map<String, Object>> chronological = new ArrayList<>(orders);
        Collections.reverse(chronological);

        for (Map<String, Object> o : chronological) {
            Instant created = parseInstantSafe(o.get("created_at"));
            double total = ((Number) o.get("total")).doubleValue();
            if (created != null && !created.isBefore(startOfMonth)) {
                totalRevenue += total;
                completedOrders++;
            }
            if (created != null && !created.isBefore(last7Days)) {
                String label = dayFmt.format(created);
                dailyRevenue.merge(label, total, Double::sum);
                dailyOrders.merge(label, 1, Integer::sum);
            }
        }

        // Category stock distribution & low-stock alerts
        Map<String, Integer> categoryStockMap = new LinkedHashMap<>();
        Map<String, String> productCategoryLookup = new HashMap<>();
        List<Map<String, Object>> lowStockProducts = new ArrayList<>();

        double inventoryValue = 0.0;
        int lowStockCount = 0;

        for (Map<String, Object> p : products) {
            String catName = String.valueOf(p.get("category_name"));
            int stock = ((Number) p.get("stock_quantity")).intValue();
            int threshold = ((Number) p.get("low_stock_threshold")).intValue();
            double costPrice = p.get("cost_price") != null ? ((Number) p.get("cost_price")).doubleValue() : 0.0;
            inventoryValue += stock * costPrice;
            categoryStockMap.merge(catName, stock, Integer::sum);
            productCategoryLookup.put(String.valueOf(p.get("name")), catName);

            if (stock <= threshold) {
                lowStockCount++;
                if (lowStockProducts.size() < 10) {
                    Map<String, Object> alert = new LinkedHashMap<>(p);
                    alert.put("categories", Map.of("name", catName));
                    lowStockProducts.add(alert);
                }
            }
        }

        List<Map<String, Object>> categoryStockData = categoryStockMap.entrySet().stream()
                .map(e -> Map.<String, Object>of("name", e.getKey(), "value", e.getValue()))
                .toList();

        List<Map<String, Object>> revenueTrendData = dailyRevenue.entrySet().stream()
                .map(e -> Map.<String, Object>of("date", e.getKey(), "revenue", Math.round(e.getValue() * 100.0) / 100.0))
                .toList();

        List<Map<String, Object>> orderTrendData = dailyOrders.entrySet().stream()
                .map(e -> Map.<String, Object>of("date", e.getKey(), "orders", e.getValue()))
                .toList();

        // Top selling products & category revenue (30d)
        Map<String, int[]> prodQty = new HashMap<>();
        Map<String, Double> prodRev = new HashMap<>();
        Map<String, Double> catRev = new HashMap<>();

        for (Map<String, Object> item : items30d) {
            String name = String.valueOf(item.get("product_name"));
            int qty = ((Number) item.get("quantity")).intValue();
            double price = ((Number) item.get("total_price")).doubleValue();
            prodQty.computeIfAbsent(name, k -> new int[]{0})[0] += qty;
            prodRev.merge(name, price, Double::sum);
            String cat = productCategoryLookup.getOrDefault(name, "Uncategorized");
            catRev.merge(cat, price, Double::sum);
        }

        List<Map<String, Object>> topSellingProducts = prodQty.entrySet().stream()
                .sorted((a, b) -> Integer.compare(b.getValue()[0], a.getValue()[0]))
                .limit(5)
                .map(e -> {
                    String n = e.getKey();
                    String shortName = n.length() > 20 ? n.substring(0, 20) + "..." : n;
                    return Map.<String, Object>of(
                            "name", shortName,
                            "quantity", e.getValue()[0],
                            "revenue", Math.round(prodRev.getOrDefault(n, 0.0) * 100.0) / 100.0
                    );
                })
                .toList();

        List<Map<String, Object>> categoryRevenueData = catRev.entrySet().stream()
                .sorted((a, b) -> Double.compare(b.getValue(), a.getValue()))
                .map(e -> Map.<String, Object>of("name", e.getKey(), "revenue", Math.round(e.getValue() * 100.0) / 100.0))
                .toList();

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalRevenue", Math.round(totalRevenue * 100.0) / 100.0);
        stats.put("completedOrders", completedOrders);
        stats.put("activeSKUs", products.size());
        stats.put("inventoryValue", Math.round(inventoryValue * 100.0) / 100.0);
        stats.put("lowStockCount", lowStockCount);
        stats.put("totalPurchases", scalarDouble("SELECT COALESCE(SUM(total_amount), 0) FROM purchase_orders WHERE user_id = ? AND status <> 'CANCELLED'", userId));
        stats.put("outstandingReceivables", scalarDouble("SELECT COALESCE(SUM(balance_due), 0) FROM invoices WHERE user_id = ? AND doc_type IN ('SALES','DEBIT_NOTE') AND status NOT IN ('DRAFT','CANCELLED','PAID')", userId));
        stats.put("outstandingPayables", scalarDouble("SELECT COALESCE(SUM(outstanding_balance), 0) FROM suppliers WHERE user_id = ? AND is_archived = FALSE", userId));
        stats.put("pendingOrders", scalarInt("SELECT COUNT(*) FROM orders WHERE user_id = ? AND status IN ('PENDING','CONFIRMED','PARTIAL')", userId));
        stats.put("activeShipments", scalarInt("SELECT COUNT(*) FROM shipments WHERE user_id = ? AND status IN ('CREATED','PICKED_UP','IN_TRANSIT','OUT_FOR_DELIVERY','RESCHEDULED')", userId));
        stats.put("deliveredShipments", scalarInt("SELECT COUNT(*) FROM shipments WHERE user_id = ? AND status = 'DELIVERED'", userId));
        stats.put("failedDeliveries", scalarInt("SELECT COUNT(*) FROM shipments WHERE user_id = ? AND status IN ('FAILED','RTO_INITIATED','RTO_DELIVERED')", userId));

        List<Map<String, Object>> recentTransactions = fetchRecentTransactions(userId);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("stats", stats);
        result.put("lowStockProducts", lowStockProducts);
        result.put("categoryStockData", categoryStockData);
        result.put("revenueTrendData", revenueTrendData);
        result.put("orderTrendData", orderTrendData);
        result.put("topSellingProducts", topSellingProducts);
        result.put("categoryRevenueData", categoryRevenueData);
        result.put("recentTransactions", recentTransactions);
        return result;
    }

    @GetMapping("/reports")
    public Map<String, Object> getReports(
            @RequestHeader("X-User-Id") String userId,
            @RequestParam(value = "period", defaultValue = "daily") String period,
            @RequestParam(value = "fromDate", required = false) String fromDate,
            @RequestParam(value = "toDate", required = false) String toDate
    ) {
        String from = (fromDate != null && !fromDate.isBlank()) ? fromDate : LocalDate.now(ZoneOffset.UTC).minusDays(30).toString();
        String to = (toDate != null && !toDate.isBlank()) ? toDate : LocalDate.now(ZoneOffset.UTC).toString();

        List<Map<String, Object>> orders = jdbc.queryForList(
                "SELECT id, order_number, COALESCE(customer_name, 'Walk-in Customer') AS customer_name, subtotal, tax, total, status, created_at FROM orders WHERE user_id = ? AND status <> 'cancelled' ORDER BY created_at ASC",
                userId
        );

        Map<String, double[]> seriesMap = new LinkedHashMap<>();
        Map<String, double[]> custMap = new LinkedHashMap<>();

        for (Map<String, Object> o : orders) {
            Instant created = parseInstantSafe(o.get("created_at"));
            if (created == null) continue;
            LocalDate day = created.atZone(ZoneOffset.UTC).toLocalDate();
            String dayStr = day.toString();
            if (dayStr.compareTo(from) < 0 || dayStr.compareTo(to) > 0) continue;

            String bucket = switch (period.toLowerCase()) {
                case "weekly" -> day.getYear() + "-W" + String.format("%02d", day.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR));
                case "monthly" -> dayStr.substring(0, 7);
                default -> dayStr;
            };
            double total = ((Number) o.get("total")).doubleValue();
            seriesMap.computeIfAbsent(bucket, k -> new double[]{0, 0});
            seriesMap.get(bucket)[0] += 1;
            seriesMap.get(bucket)[1] += total;

            String cust = String.valueOf(o.get("customer_name"));
            custMap.computeIfAbsent(cust, k -> new double[]{0, 0});
            custMap.get(cust)[0] += 1;
            custMap.get(cust)[1] += total;
        }

        List<Map<String, Object>> salesSeries = seriesMap.entrySet().stream()
                .map(e -> Map.<String, Object>of(
                        "bucket", e.getKey(),
                        "orders", (int) e.getValue()[0],
                        "revenue", round2(e.getValue()[1])
                )).toList();

        List<Map<String, Object>> customerSales = custMap.entrySet().stream()
                .sorted((a, b) -> Double.compare(b.getValue()[1], a.getValue()[1]))
                .map(e -> Map.<String, Object>of(
                        "customer_name", e.getKey(),
                        "order_count", (int) e.getValue()[0],
                        "total_sales", round2(e.getValue()[1])
                )).toList();

        List<Map<String, Object>> productSales = jdbc.queryForList(
                """
                SELECT oi.product_name, COALESCE(SUM(oi.quantity), 0) AS qty_sold,
                       COALESCE(SUM(oi.total_price), 0) AS revenue
                FROM order_items oi
                JOIN orders o ON oi.order_id = o.id
                WHERE o.user_id = ? AND o.status <> 'cancelled'
                  AND SUBSTRING(o.created_at, 1, 10) BETWEEN ? AND ?
                GROUP BY oi.product_name
                ORDER BY revenue DESC
                """,
                userId, from, to
        );

        List<Map<String, Object>> inventoryReport = jdbc.queryForList(
                """
                SELECT p.sku, p.name, p.item_type, p.unit, p.stock_quantity, p.reserved_quantity,
                       p.low_stock_threshold, p.cost_price, p.selling_price,
                       ROUND(p.stock_quantity * p.cost_price, 2) AS cost_value,
                       ROUND(p.stock_quantity * p.selling_price, 2) AS retail_value
                FROM products p
                WHERE p.user_id = ? AND p.is_archived = FALSE
                ORDER BY p.name ASC
                """,
                userId
        );

        List<Map<String, Object>> paymentReport = jdbc.queryForList(
                """
                SELECT payment_mode, COUNT(*) AS tx_count, COALESCE(SUM(amount), 0) AS total_amount
                FROM payments
                WHERE user_id = ? AND status <> 'REFUNDED' AND payment_date BETWEEN ? AND ?
                GROUP BY payment_mode
                ORDER BY total_amount DESC
                """,
                userId, from, to
        );

        List<Map<String, Object>> shipmentReport = jdbc.queryForList(
                """
                SELECT tracking_number, customer_name, driver_name, vehicle_number, status,
                       package_weight_kg, shipping_charge, estimated_delivery_date, delivered_at, created_at
                FROM shipments
                WHERE user_id = ? AND SUBSTRING(created_at, 1, 10) BETWEEN ? AND ?
                ORDER BY created_at DESC
                """,
                userId, from, to
        );

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("fromDate", from);
        out.put("toDate", to);
        out.put("period", period);
        out.put("salesSeries", salesSeries);
        out.put("customerSales", customerSales);
        out.put("productSales", productSales);
        out.put("inventoryReport", inventoryReport);
        out.put("paymentReport", paymentReport);
        out.put("shipmentReport", shipmentReport);
        return out;
    }

    private double scalarDouble(String sql, Object... args) {
        try {
            Double val = jdbc.queryForObject(sql, Double.class, args);
            return val != null ? round2(val) : 0.0;
        } catch (Exception ex) {
            return 0.0;
        }
    }

    private int scalarInt(String sql, Object... args) {
        try {
            Integer val = jdbc.queryForObject(sql, Integer.class, args);
            return val != null ? val : 0;
        } catch (Exception ex) {
            return 0;
        }
    }

    private List<Map<String, Object>> fetchRecentTransactions(String userId) {
        try {
            return jdbc.queryForList(
                    """
                    SELECT 'ORDER' AS kind, CONCAT('Order #', order_number) AS ref_no,
                           COALESCE(customer_name, 'Walk-in') AS party, total AS amount, status, created_at
                    FROM orders WHERE user_id = ?
                    UNION ALL
                    SELECT 'PAYMENT' AS kind, receipt_number AS ref_no, customer_name AS party, amount, status, created_at
                    FROM payments WHERE user_id = ?
                    UNION ALL
                    SELECT 'PURCHASE' AS kind, po_number AS ref_no, supplier_name AS party, total_amount AS amount, status, created_at
                    FROM purchase_orders WHERE user_id = ?
                    ORDER BY created_at DESC
                    LIMIT 10
                    """,
                    userId, userId, userId
            );
        } catch (Exception ex) {
            return List.of();
        }
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    @GetMapping("/overview")
    public Map<String, Object> getAnalyticsOverview(@RequestHeader("X-User-Id") String userId) {
        Instant now = Instant.now();
        Instant last30d = now.minus(30, ChronoUnit.DAYS);
        Instant last7d = now.minus(7, ChronoUnit.DAYS);

        List<Map<String, Object>> orders = fetchCompletedOrders(userId);
        List<Map<String, Object>> products = fetchUserProducts(userId);
        List<Map<String, Object>> items30d = fetchOrderItemsSince(userId, last30d.toString());

        double rev30 = 0;
        double rev7 = 0;
        double totalAll = 0;
        for (Map<String, Object> o : orders) {
            double total = ((Number) o.get("total")).doubleValue();
            totalAll += total;
            Instant created = parseInstantSafe(o.get("created_at"));
            if (created != null && !created.isBefore(last30d)) rev30 += total;
            if (created != null && !created.isBefore(last7d)) rev7 += total;
        }

        int totalOrders = orders.size();
        double avgOrderValue = totalOrders > 0 ? totalAll / totalOrders : 0.0;
        double forecast90 = (rev30 / 30.0) * 90.0;

        double inventoryValue = 0;
        for (Map<String, Object> p : products) {
            int qty = ((Number) p.get("stock_quantity")).intValue();
            double cost = ((Number) p.get("cost_price")).doubleValue();
            inventoryValue += qty * cost;
        }

        double sales30 = 0;
        for (Map<String, Object> item : items30d) {
            int qty = ((Number) item.get("quantity")).intValue();
            double price = ((Number) item.get("unit_price")).doubleValue();
            sales30 += qty * price;
        }

        double stockToSalesRatio = sales30 > 0 ? inventoryValue / sales30 : 0.0;
        double dailySales = sales30 / 30.0;
        double daysOfSupply = dailySales > 0 ? inventoryValue / dailySales : 0.0;

        return Map.of(
                "salesData", Map.of(
                        "last30DaysRevenue", rev30,
                        "last7DaysRevenue", rev7,
                        "totalOrders", totalOrders,
                        "avgOrderValue", avgOrderValue,
                        "forecastNext90Days", forecast90
                ),
                "performanceData", Map.of(
                        "inventoryValue", inventoryValue,
                        "stockToSalesRatio", stockToSalesRatio,
                        "daysOfSupply", daysOfSupply
                )
        );
    }

    @PostMapping("/predictions")
    public List<Map<String, Object>> getPredictions(@RequestHeader("X-User-Id") String userId) {
        List<Map<String, Object>> products = fetchUserProducts(userId);
        if (products.isEmpty()) return List.of();

        Instant now = Instant.now();
        Instant cutoff21d = now.minus(21, ChronoUnit.DAYS);
        List<Map<String, Object>> recentItems = fetchOrderItemsSince(userId, cutoff21d.toString());

        Map<String, int[]> lagsByProduct = new HashMap<>();
        for (Map<String, Object> p : products) {
            lagsByProduct.put(String.valueOf(p.get("id")), new int[]{0, 0, 0});
        }

        for (Map<String, Object> item : recentItems) {
            String pid = String.valueOf(item.get("product_id"));
            int[] lags = lagsByProduct.get(pid);
            if (lags == null) continue;
            Instant created = parseInstantSafe(item.get("created_at"));
            if (created == null) continue;

            double ageDays = ChronoUnit.SECONDS.between(created, now) / 86400.0;
            int qty = ((Number) item.get("quantity")).intValue();
            if (ageDays >= 0 && ageDays < 7) lags[0] += qty;
            else if (ageDays >= 7 && ageDays < 14) lags[1] += qty;
            else if (ageDays >= 14 && ageDays <= 21) lags[2] += qty;
        }

        // Batch call Python ML microservice for products that have real sales history
        List<Map<String, Object>> mlRequests = new ArrayList<>();
        for (Map<String, Object> p : products) {
            String pid = String.valueOf(p.get("id"));
            int[] lags = lagsByProduct.get(pid);
            if (lags[0] + lags[1] + lags[2] > 0) {
                mlRequests.add(Map.of(
                        "product_id", pid,
                        "category", String.valueOf(p.get("category_name")),
                        "lags", List.of(lags[0], lags[1], lags[2])
                ));
            }
        }

        Map<String, Double> mlPredByProduct = new HashMap<>();
        if (!mlRequests.isEmpty()) {
            try {
                List<Map<String, Object>> mlResp = mlClient.post()
                        .uri("/bulk_predict")
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(mlRequests)
                        .retrieve()
                        .body(new ParameterizedTypeReference<>() {});
                if (mlResp != null) {
                    for (Map<String, Object> r : mlResp) {
                        String pid = String.valueOf(r.get("product_id"));
                        double pred = ((Number) r.get("predicted_sales")).doubleValue();
                        mlPredByProduct.put(pid, pred);
                    }
                }
            } catch (Exception ex) {
                // Fallback gracefully to rolling mean if ML microservice is temporarily offline
                for (Map<String, Object> req : mlRequests) {
                    String pid = String.valueOf(req.get("product_id"));
                    int[] lags = lagsByProduct.get(pid);
                    mlPredByProduct.put(pid, (lags[0] + lags[1] + lags[2]) / 3.0);
                }
            }
        }

        List<Map<String, Object>> results = new ArrayList<>();
        for (Map<String, Object> p : products) {
            String pid = String.valueOf(p.get("id"));
            String name = String.valueOf(p.get("name"));
            String sku = String.valueOf(p.get("sku"));
            String cat = String.valueOf(p.get("category_name"));
            int currentStock = ((Number) p.get("stock_quantity")).intValue();
            int threshold = ((Number) p.get("low_stock_threshold")).intValue();
            int[] lags = lagsByProduct.get(pid);

            double predictedSales;
            double safetyStock;
            String decision;
            String forecastSource;

            if (mlPredByProduct.containsKey(pid)) {
                predictedSales = mlPredByProduct.get(pid);
                safetyStock = Math.max(predictedSales * 1.2, threshold);
                forecastSource = "ml_sales_history";

                if (currentStock <= threshold || predictedSales > currentStock) {
                    decision = "restock";
                } else if (currentStock > Math.max(predictedSales * 2.5, threshold * 3.0)) {
                    decision = "overstock";
                } else {
                    decision = "ok";
                }
            } else {
                predictedSales = 0.0;
                safetyStock = threshold;
                forecastSource = "threshold_cold_start";

                if (currentStock <= threshold) {
                    decision = "restock";
                } else if (currentStock > Math.max(threshold * 3, 1)) {
                    decision = "overstock";
                } else {
                    decision = "ok";
                }
            }

            int reorderQty = Math.max(0, (int) Math.ceil(safetyStock - currentStock));

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("product_id", pid);
            row.put("product_name", name);
            row.put("product_sku", sku);
            row.put("category", cat.toLowerCase());
            row.put("pred_next_week_units", Math.round(predictedSales * 100.0) / 100.0);
            row.put("current_stock", currentStock);
            row.put("decision", decision);
            row.put("reorder_qty", reorderQty);
            row.put("safety_stock_estimate", Math.round(safetyStock * 100.0) / 100.0);
            row.put("forecast_source", forecastSource);
            row.put("weekly_sales_lags", List.of(lags[0], lags[1], lags[2]));
            results.add(row);
        }

        results.sort((a, b) -> {
            boolean aRestock = "restock".equals(a.get("decision"));
            boolean bRestock = "restock".equals(b.get("decision"));
            if (aRestock != bRestock) return aRestock ? -1 : 1;
            return Integer.compare(((Number) b.get("reorder_qty")).intValue(), ((Number) a.get("reorder_qty")).intValue());
        });

        return results;
    }

    @GetMapping("/chat-context")
    public Map<String, Object> getChatContext(@RequestHeader("X-User-Id") String userId) {
        List<Map<String, Object>> products = fetchUserProducts(userId).stream()
                .map(p -> {
                    Map<String, Object> copy = new LinkedHashMap<>(p);
                    copy.put("categories", Map.of("name", p.get("category_name")));
                    return copy;
                })
                .toList();

        List<Map<String, Object>> recentOrders = fetchCompletedOrders(userId).stream()
                .limit(20)
                .toList();

        return Map.of(
                "products", products,
                "recentOrders", recentOrders
        );
    }
}
