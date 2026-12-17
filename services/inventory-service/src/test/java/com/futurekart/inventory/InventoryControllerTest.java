package com.futurekart.inventory;

import com.futurekart.inventory.controller.InventoryController;
import com.futurekart.inventory.controller.InventoryController.DeductItemRequest;
import com.futurekart.inventory.controller.InventoryController.RestockRequest;
import com.futurekart.inventory.entity.Product;
import com.futurekart.inventory.repository.CategoryRepository;
import com.futurekart.inventory.repository.ProductRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class InventoryControllerTest {

    @Test
    @SuppressWarnings("unchecked")
    void restockAndDeductStockReturnAuthoritativePricesAndRejectOversell() {
        ProductRepository productRepo = mock(ProductRepository.class);
        CategoryRepository categoryRepo = mock(CategoryRepository.class);
        InventoryController controller = new InventoryController(productRepo, categoryRepo);

        Product p = new Product();
        p.setId("prod-1");
        p.setName("Test Item");
        p.setSku("TST-1");
        p.setSellingPrice(299.0);
        p.setStockQuantity(5);
        p.setUserId("u1");

        when(productRepo.findByIdAndUserId("prod-1", "u1")).thenReturn(Optional.of(p));
        when(productRepo.save(any(Product.class))).thenAnswer(inv -> inv.getArgument(0));
        when(categoryRepo.findByUserIdOrderByNameAsc("u1")).thenReturn(List.of());

        ResponseEntity<?> restockResp = controller.restockProduct("u1", "prod-1", new RestockRequest(10));
        assertEquals(HttpStatus.OK, restockResp.getStatusCode());
        assertEquals(15, p.getStockQuantity());

        assertThrows(IllegalArgumentException.class, () ->
                controller.deductStock("u1", null, List.of(new DeductItemRequest("prod-1", 20))));

        ResponseEntity<?> okDeduct = controller.deductStock("u1", null, List.of(new DeductItemRequest("prod-1", 4)));
        assertEquals(HttpStatus.OK, okDeduct.getStatusCode());
        assertEquals(11, p.getStockQuantity());

        List<Map<String, Object>> verified = (List<Map<String, Object>>) okDeduct.getBody();
        assertNotNull(verified);
        assertEquals(299.0, verified.get(0).get("unit_price"));
    }
}
