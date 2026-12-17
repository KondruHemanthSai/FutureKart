package com.futurekart.order.repository;

import com.futurekart.order.entity.InvoiceSequence;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface InvoiceSequenceRepository extends JpaRepository<InvoiceSequence, String> {
    Optional<InvoiceSequence> findByUserIdAndFinancialYearAndDocType(String userId, String financialYear, String docType);
}
