package com.futurekart.order.repository;

import com.futurekart.order.entity.InvoiceItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InvoiceItemRepository extends JpaRepository<InvoiceItem, String> {
    List<InvoiceItem> findByInvoiceIdIn(List<String> invoiceIds);
    List<InvoiceItem> findByInvoiceId(String invoiceId);
    void deleteByInvoiceId(String invoiceId);
}
