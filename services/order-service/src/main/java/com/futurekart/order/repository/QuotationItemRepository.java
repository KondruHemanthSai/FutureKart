package com.futurekart.order.repository;

import com.futurekart.order.entity.QuotationItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface QuotationItemRepository extends JpaRepository<QuotationItem, String> {
    List<QuotationItem> findByQuotationIdIn(List<String> quotationIds);
    List<QuotationItem> findByQuotationId(String quotationId);
    void deleteByQuotationId(String quotationId);
}
