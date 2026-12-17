package com.futurekart.order.repository;

import com.futurekart.order.entity.PaymentAllocation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PaymentAllocationRepository extends JpaRepository<PaymentAllocation, String> {
    List<PaymentAllocation> findByPaymentIdIn(List<String> paymentIds);
    List<PaymentAllocation> findByPaymentId(String paymentId);
    List<PaymentAllocation> findByInvoiceId(String invoiceId);
}
