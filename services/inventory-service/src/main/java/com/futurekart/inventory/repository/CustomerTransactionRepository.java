package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.CustomerTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CustomerTransactionRepository extends JpaRepository<CustomerTransaction, String> {
    List<CustomerTransaction> findByCustomerIdAndUserIdOrderByTxDateAscCreatedAtAsc(String customerId, String userId);
}
