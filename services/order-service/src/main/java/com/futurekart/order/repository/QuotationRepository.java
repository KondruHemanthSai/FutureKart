package com.futurekart.order.repository;

import com.futurekart.order.entity.Quotation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface QuotationRepository extends JpaRepository<Quotation, String> {
    List<Quotation> findByUserIdOrderByCreatedAtDesc(String userId);
    Optional<Quotation> findByIdAndUserId(String id, String userId);
    Optional<Quotation> findByShareToken(String shareToken);
}
