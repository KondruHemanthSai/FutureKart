package com.futurekart.inventory;

import com.futurekart.inventory.entity.Category;
import com.futurekart.inventory.entity.Product;
import com.futurekart.inventory.repository.CategoryRepository;
import com.futurekart.inventory.repository.ProductRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Instant;
import java.util.List;

@Configuration
@ConditionalOnProperty(name = "app.seed-demo", havingValue = "true")
public class DemoInventorySeeder {

    private static final String DEMO_USER_ID = "11111111-1111-4111-8111-111111111111";

    @Bean
    CommandLineRunner seedDemoInventory(CategoryRepository categoryRepo, ProductRepository productRepo) {
        return args -> {
            if (!productRepo.findByUserIdOrderByNameAsc(DEMO_USER_ID).isEmpty()) {
                return;
            }
            String now = Instant.now().toString();

            if (categoryRepo.findByUserIdOrderByNameAsc(DEMO_USER_ID).isEmpty()) {
                Category c1 = new Category();
                c1.setId("cat-elec-0001-4000-8000-000000000001");
                c1.setName("Electronics");
                c1.setDescription("Gadgets, chargers, and smart devices");
                c1.setUserId(DEMO_USER_ID);
                c1.setCreatedAt(now);

                Category c2 = new Category();
                c2.setId("cat-drnk-0002-4000-8000-000000000002");
                c2.setName("Drinks");
                c2.setDescription("Coffee, tea, and cold beverages");
                c2.setUserId(DEMO_USER_ID);
                c2.setCreatedAt(now);

                Category c3 = new Category();
                c3.setId("cat-food-0003-4000-8000-000000000003");
                c3.setName("Food");
                c3.setDescription("Snacks and pantry items");
                c3.setUserId(DEMO_USER_ID);
                c3.setCreatedAt(now);

                categoryRepo.saveAll(List.of(c1, c2, c3));
            }

            Product p1 = new Product();
            p1.setId("prod-0001-4000-8000-000000000001");
            p1.setName("Wireless Earbuds Pro");
            p1.setSku("ELEC-001");
            p1.setDescription("ANC Bluetooth 5.3 earbuds with charging case");
            p1.setCategoryId("cat-elec-0001-4000-8000-000000000001");
            p1.setSupplier("TechSupply Co");
            p1.setCostPrice(1200.0);
            p1.setSellingPrice(2499.0);
            p1.setStockQuantity(6);
            p1.setLowStockThreshold(10);
            p1.setUserId(DEMO_USER_ID);
            p1.setCreatedAt(now);
            p1.setUpdatedAt(now);

            Product p2 = new Product();
            p2.setId("prod-0002-4000-8000-000000000002");
            p2.setName("USB-C Fast Charger 65W");
            p2.setSku("ELEC-002");
            p2.setDescription("GaN dual-port fast wall charger");
            p2.setCategoryId("cat-elec-0001-4000-8000-000000000001");
            p2.setSupplier("TechSupply Co");
            p2.setCostPrice(650.0);
            p2.setSellingPrice(1299.0);
            p2.setStockQuantity(30);
            p2.setLowStockThreshold(10);
            p2.setUserId(DEMO_USER_ID);
            p2.setCreatedAt(now);
            p2.setUpdatedAt(now);

            Product p3 = new Product();
            p3.setId("prod-0003-4000-8000-000000000003");
            p3.setName("Artisan Cold Brew Bottle");
            p3.setSku("DRK-001");
            p3.setDescription("250ml chilled specialty cold brew coffee");
            p3.setCategoryId("cat-drnk-0002-4000-8000-000000000002");
            p3.setSupplier("RoastCraft");
            p3.setCostPrice(55.0);
            p3.setSellingPrice(140.0);
            p3.setStockQuantity(45);
            p3.setLowStockThreshold(15);
            p3.setUserId(DEMO_USER_ID);
            p3.setCreatedAt(now);
            p3.setUpdatedAt(now);

            productRepo.saveAll(List.of(p1, p2, p3));
        };
    }
}
