package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.Customer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CustomerRepository extends JpaRepository<Customer, String> {
    List<Customer> findByUserIdOrderByNameAsc(String userId);
    Optional<Customer> findByIdAndUserId(String id, String userId);
    Optional<Customer> findByUserIdAndEmailIgnoreCase(String userId, String email);
    Optional<Customer> findByUserIdAndPhone(String userId, String phone);
    Optional<Customer> findByUserIdAndGstinIgnoreCase(String userId, String gstin);
}
