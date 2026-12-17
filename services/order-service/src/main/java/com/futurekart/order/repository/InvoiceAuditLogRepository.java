package com.futurekart.order.repository;

import com.futurekart.order.entity.InvoiceAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InvoiceAuditLogRepository extends JpaRepository<InvoiceAuditLog, String> {
    List<InvoiceAuditLog> findByInvoiceIdOrderByCreatedAtDesc(String invoiceId);
}
