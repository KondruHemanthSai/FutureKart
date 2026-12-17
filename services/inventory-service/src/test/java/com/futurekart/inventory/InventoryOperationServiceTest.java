package com.futurekart.inventory;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.futurekart.inventory.controller.InventoryController.DeductItemRequest;
import com.futurekart.inventory.entity.Product;
import com.futurekart.inventory.repository.ProductRepository;
import com.futurekart.inventory.service.InventoryOperationService;
import com.futurekart.inventory.service.StockLedgerService;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class InventoryOperationServiceTest {
    @Test
    void newDeductionLocksProductAndPersistsReplayResultWithMovement() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        ProductRepository products = mock(ProductRepository.class);
        StockLedgerService ledger = mock(StockLedgerService.class);
        InventoryOperationService service = new InventoryOperationService(jdbc, products, ledger, new ObjectMapper());
        Product product = product("p-1", 3);
        when(jdbc.queryForMap(contains("FOR UPDATE"), eq("u-1"), eq("purchase-1")))
                .thenReturn(operation("DEDUCT", hash("DEDUCT", List.of(new DeductItemRequest("p-1", 2))), "PENDING", null));
        when(products.lockByIdAndUserId("p-1", "u-1")).thenReturn(Optional.of(product));

        List<Map<String, Object>> result = service.deduct("u-1", "purchase-1", List.of(new DeductItemRequest("p-1", 2)));

        assertEquals(1, result.size());
        assertEquals("p-1", result.get(0).get("product_id"));
        verify(products).lockByIdAndUserId("p-1", "u-1");
        verify(ledger).applyMovement(eq("u-1"), same(product), isNull(), isNull(), eq("SALE"), eq(-2),
                any(), eq("ORDER"), eq("purchase-1"), contains("purchase-1"));
        verify(jdbc).update(contains("SET status='COMPLETED'"), anyString(), any(), eq("u-1"), eq("purchase-1"));
    }

    @Test
    void completedDeductionReplaysSavedResponseWithoutTouchingStock() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        ProductRepository products = mock(ProductRepository.class);
        StockLedgerService ledger = mock(StockLedgerService.class);
        InventoryOperationService service = new InventoryOperationService(jdbc, products, ledger, new ObjectMapper());
        String saved = "[{\"product_id\":\"p-1\",\"product_name\":\"Item\",\"item_type\":\"product\",\"quantity\":1,\"unit_price\":12.5,\"hsn_sac_code\":\"\",\"tax_exempt\":false,\"tax_rate\":5.0}]";
        when(jdbc.queryForMap(contains("FOR UPDATE"), eq("u-1"), eq("purchase-2")))
                .thenReturn(operation("DEDUCT", hash("DEDUCT", List.of(new DeductItemRequest("p-1", 1))), "COMPLETED", saved));

        List<Map<String, Object>> replay = service.deduct("u-1", "purchase-2", List.of(new DeductItemRequest("p-1", 1)));

        assertEquals("p-1", replay.get(0).get("product_id"));
        verifyNoInteractions(products, ledger);
        verify(jdbc, times(1)).update(contains("INSERT INTO inventory_operations"), any(), any(), any(), any(), any(), any());
    }

    @Test
    void keyReuseWithDifferentRequestIsRejected() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        InventoryOperationService service = new InventoryOperationService(jdbc, mock(ProductRepository.class),
                mock(StockLedgerService.class), new ObjectMapper());
        when(jdbc.queryForMap(contains("FOR UPDATE"), eq("u-1"), eq("purchase-3")))
                .thenReturn(operation("DEDUCT", "not-the-request-hash", "COMPLETED", "[]"));

        assertThrows(IllegalArgumentException.class, () ->
                service.deduct("u-1", "purchase-3", List.of(new DeductItemRequest("different", 1))));
    }

    private static Map<String, Object> operation(String type, String hash, String status, String response) {
        Map<String, Object> row = new HashMap<>();
        row.put("operation_type", type);
        row.put("request_hash", hash);
        row.put("status", status);
        row.put("response_json", response);
        return row;
    }

    private static String hash(String type, List<DeductItemRequest> items) {
        try {
            var method = InventoryOperationService.class.getDeclaredMethod("hash", String.class, List.class);
            method.setAccessible(true);
            return (String) method.invoke(new InventoryOperationService(mock(JdbcTemplate.class),
                    mock(ProductRepository.class), mock(StockLedgerService.class), new ObjectMapper()), type, items);
        } catch (Exception e) {
            throw new AssertionError(e);
        }
    }

    private static Product product(String id, int quantity) {
        Product p = new Product();
        p.setId(id);
        p.setName("Item");
        p.setUserId("u-1");
        p.setItemType("product");
        p.setStockQuantity(quantity);
        p.setReservedQuantity(0);
        p.setSellingPrice(12.5);
        p.setTaxRate(5.0);
        return p;
    }
}
