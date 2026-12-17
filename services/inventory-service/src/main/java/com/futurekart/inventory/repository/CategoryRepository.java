package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.Category;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CategoryRepository extends JpaRepository<Category, String> {
    List<Category> findByUserIdOrderByNameAsc(String userId);
}
