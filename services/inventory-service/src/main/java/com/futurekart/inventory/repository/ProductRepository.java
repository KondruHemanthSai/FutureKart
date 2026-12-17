package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.Product;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;

public interface ProductRepository extends JpaRepository<Product, String> {
    List<Product> findByUserIdOrderByNameAsc(String userId);
    Optional<Product> findByIdAndUserId(String id, String userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Product p where p.id = :id and p.userId = :userId")
    Optional<Product> lockByIdAndUserId(@Param("id") String id, @Param("userId") String userId);
}
