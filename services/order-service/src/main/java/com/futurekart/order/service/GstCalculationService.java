package com.futurekart.order.service;

import com.futurekart.order.entity.Invoice;
import com.futurekart.order.entity.InvoiceAuditLog;
import com.futurekart.order.entity.InvoiceItem;
import com.futurekart.order.repository.InvoiceAuditLogRepository;
import com.futurekart.order.repository.InvoiceItemRepository;
import com.futurekart.order.repository.InvoiceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

/**
 * Unified GST invoice calculation, creation, finalization, and audit logging service
 * shared across InvoiceController, OrderController, and QuotationController.
 */
@Service
public class GstCalculationService {

    public record LineInput(
            String product_id,
            String product_name,
            String hsn_sac_code,
            int quantity,
            double unit_price,
            String discount_type,
            double discount_value,
            double tax_rate,
            boolean tax_exempt
    ) {}

    public record InvoiceSpec(
            String doc_type,
            String parent_invoice_id,
            String order_id,
            String quotation_id,
            String customer_id,
            String customer_name,
            String customer_gstin,
            String billing_address,
            String shipping_address,
            String place_of_supply,
            String supply_type,
            String tax_mode,
            double invoice_discount_amount,
            double shipping_charges,
            double additional_charges,
            boolean auto_round_off,
            String issue_date,
            String due_date,
            String payment_terms,
            String terms_and_conditions,
            String notes,
            boolean issue_now,
            List<LineInput> items
    ) {}

    private final InvoiceRepository invoiceRepo;
    private final InvoiceItemRepository itemRepo;
    private final InvoiceAuditLogRepository auditRepo;
    private final BillingSupportService billingSupport;

    public GstCalculationService(
            InvoiceRepository invoiceRepo,
            InvoiceItemRepository itemRepo,
            InvoiceAuditLogRepository auditRepo,
            BillingSupportService billingSupport
    ) {
        this.invoiceRepo = invoiceRepo;
        this.itemRepo = itemRepo;
        this.auditRepo = auditRepo;
        this.billingSupport = billingSupport;
    }

    @Transactional
    public Map<String, Object> createInvoice(String userId, InvoiceSpec spec) {
        String now = Instant.now().toString();
        String docType = normalizeDocType(spec.doc_type());
        String invoiceId = UUID.randomUUID().toString();
        Map<String, Object> biz = billingSupport.fetchBusinessConfig(userId);
        String fy = String.valueOf(biz.getOrDefault("financial_year", "2026-27"));
        String invNumber = billingSupport.nextDocumentNumber(userId, docType, fy);

        Invoice inv = new Invoice();
        inv.setId(invoiceId);
        inv.setUserId(userId);
        inv.setInvoiceNumber(invNumber);
        inv.setFinancialYear(fy);
        inv.setDocType(docType);
        inv.setParentInvoiceId(spec.parent_invoice_id());
        inv.setOrderId(spec.order_id());
        inv.setQuotationId(spec.quotation_id());
        inv.setCreatedAt(now);

        List<InvoiceItem> items = populateAndCalculate(inv, spec, now);
        if (spec.issue_now()) {
            finalizeInternal(inv, userId, now, "Created and finalized " + inv.getInvoiceNumber());
        } else {
            inv.setStatus("DRAFT");
            inv.setLocked(false);
            invoiceRepo.save(inv);
            logAudit(userId, inv.getId(), "CREATED_DRAFT", "Draft " + docType + " created");
        }
        itemRepo.saveAll(items);

        return Map.of("invoice", inv, "items", items);
    }

    @Transactional
    public List<InvoiceItem> populateAndCalculate(Invoice inv, InvoiceSpec spec, String now) {
        billingSupport.requireOwnedCustomer(inv.getUserId(), spec.customer_id());
        String supplyType = "INTER_STATE".equalsIgnoreCase(spec.supply_type()) ? "INTER_STATE" : "INTRA_STATE";
        String taxMode = "INCLUSIVE".equalsIgnoreCase(spec.tax_mode()) ? "INCLUSIVE" : "EXCLUSIVE";

        inv.setCustomerId(trimOrNull(spec.customer_id()));
        inv.setCustomerName(spec.customer_name() != null && !spec.customer_name().isBlank()
                ? spec.customer_name().trim() : "Walk-in Customer");
        inv.setCustomerGstin(trimOrNull(spec.customer_gstin()));
        inv.setBillingAddress(trimOrNull(spec.billing_address()));
        inv.setShippingAddress(trimOrNull(spec.shipping_address()));
        inv.setPlaceOfSupply(trimOrNull(spec.place_of_supply()));
        inv.setSupplyType(supplyType);
        inv.setTaxMode(taxMode);
        inv.setShippingCharges(BillingSupportService.round2(Math.max(0.0, spec.shipping_charges())));
        inv.setAdditionalCharges(BillingSupportService.round2(Math.max(0.0, spec.additional_charges())));
        inv.setIssueDate(spec.issue_date() != null && !spec.issue_date().isBlank() ? spec.issue_date() : now.substring(0, 10));
        inv.setDueDate(trimOrNull(spec.due_date()));
        inv.setPaymentTerms(trimOrNull(spec.payment_terms()));
        inv.setTermsAndConditions(trimOrNull(spec.terms_and_conditions()));
        inv.setNotes(trimOrNull(spec.notes()));
        inv.setUpdatedAt(now);

        double subtotal = 0.0;
        double itemDiscTotal = 0.0;
        double cgstTotal = 0.0;
        double sgstTotal = 0.0;
        double igstTotal = 0.0;
        List<InvoiceItem> computed = new ArrayList<>();

        for (LineInput line : spec.items()) {
            double gross = line.unit_price() * line.quantity();
            String discType = "PERCENT".equalsIgnoreCase(line.discount_type()) ? "PERCENT" : "FLAT";
            double discAmt = "PERCENT".equals(discType)
                    ? gross * Math.min(100.0, Math.max(0.0, line.discount_value())) / 100.0
                    : Math.min(gross, Math.max(0.0, line.discount_value()));
            discAmt = BillingSupportService.round2(discAmt);
            double net = BillingSupportService.round2(Math.max(0.0, gross - discAmt));

            double rate = line.tax_exempt() ? 0.0 : Math.max(0.0, line.tax_rate());
            double taxable;
            double lineTax;
            double lineTotal;

            if (rate <= 0.0) {
                taxable = net;
                lineTax = 0.0;
                lineTotal = net;
            } else if ("INCLUSIVE".equals(taxMode)) {
                taxable = BillingSupportService.round2(net / (1.0 + rate / 100.0));
                lineTax = BillingSupportService.round2(net - taxable);
                lineTotal = net;
            } else {
                taxable = net;
                lineTax = BillingSupportService.round2(taxable * (rate / 100.0));
                lineTotal = BillingSupportService.round2(taxable + lineTax);
            }

            double cgst = 0.0;
            double sgst = 0.0;
            double igst = 0.0;
            if ("INTER_STATE".equals(supplyType)) {
                igst = lineTax;
            } else {
                cgst = BillingSupportService.round2(lineTax / 2.0);
                sgst = BillingSupportService.round2(lineTax - cgst);
            }

            subtotal += taxable;
            itemDiscTotal += discAmt;
            cgstTotal += cgst;
            sgstTotal += sgst;
            igstTotal += igst;

            InvoiceItem ii = new InvoiceItem();
            ii.setId(UUID.randomUUID().toString());
            ii.setInvoiceId(inv.getId());
            ii.setProductId(line.product_id());
            ii.setProductName(line.product_name());
            ii.setHsnSacCode(line.hsn_sac_code());
            ii.setQuantity(line.quantity());
            ii.setUnitPrice(BillingSupportService.round2(line.unit_price()));
            ii.setDiscountType(discType);
            ii.setDiscountValue(BillingSupportService.round2(line.discount_value()));
            ii.setDiscountAmount(discAmt);
            ii.setTaxRate(rate);
            ii.setTaxExempt(line.tax_exempt());
            ii.setTaxableAmount(taxable);
            ii.setCgstAmount(cgst);
            ii.setSgstAmount(sgst);
            ii.setIgstAmount(igst);
            ii.setLineTotal(lineTotal);
            computed.add(ii);
        }

        double invDisc = BillingSupportService.round2(Math.min(subtotal, Math.max(0.0, spec.invoice_discount_amount())));
        double taxTotal = BillingSupportService.round2(cgstTotal + sgstTotal + igstTotal);
        double rawTotal = Math.max(0.0, subtotal - invDisc + taxTotal + inv.getShippingCharges() + inv.getAdditionalCharges());
        double finalTotal = spec.auto_round_off() ? Math.round(rawTotal) : BillingSupportService.round2(rawTotal);
        double roundOff = spec.auto_round_off() ? BillingSupportService.round2(finalTotal - rawTotal) : 0.0;

        inv.setSubtotal(BillingSupportService.round2(subtotal));
        inv.setItemDiscountTotal(BillingSupportService.round2(itemDiscTotal));
        inv.setInvoiceDiscountAmount(invDisc);
        inv.setCgstAmount(BillingSupportService.round2(cgstTotal));
        inv.setSgstAmount(BillingSupportService.round2(sgstTotal));
        inv.setIgstAmount(BillingSupportService.round2(igstTotal));
        inv.setTaxAmount(taxTotal);
        inv.setRoundOffAmount(roundOff);
        inv.setTotalAmount(BillingSupportService.round2(finalTotal));
        inv.setPaidAmount(0.0);
        inv.setBalanceDue(BillingSupportService.round2(finalTotal));
        return computed;
    }

    @Transactional
    public void finalizeInternal(Invoice inv, String userId, String now, String auditMessage) {
        inv.setLocked(true);
        if ("PROFORMA".equals(inv.getDocType())) {
            inv.setStatus("UNPAID");
        } else {
            inv.setStatus(inv.getBalanceDue() <= 0.01 ? "PAID" : "UNPAID");
        }
        inv.setUpdatedAt(now);
        invoiceRepo.save(inv);
        logAudit(userId, inv.getId(), "FINALIZED", auditMessage);

        if ("SALES".equals(inv.getDocType()) || "DEBIT_NOTE".equals(inv.getDocType())) {
            billingSupport.postCustomerTransaction(userId, inv.getCustomerId(), "INVOICE",
                    inv.getTotalAmount(), inv.getInvoiceNumber(), null, "Invoice finalized");
        } else if ("CREDIT_NOTE".equals(inv.getDocType())) {
            billingSupport.postCustomerTransaction(userId, inv.getCustomerId(), "REFUND",
                    inv.getTotalAmount(), inv.getInvoiceNumber(), null, "Credit note issued");
        }
        billingSupport.emitNotification(
                userId,
                "INVOICE_CREATED",
                "IN_APP",
                inv.getCustomerName(),
                "Invoice Issued: " + inv.getInvoiceNumber(),
                "Invoice " + inv.getInvoiceNumber() + " for ₹" + inv.getTotalAmount() + " finalized.",
                "INVOICE",
                inv.getId()
        );
    }

    public void logAudit(String userId, String invoiceId, String action, String details) {
        InvoiceAuditLog log = new InvoiceAuditLog();
        log.setId(UUID.randomUUID().toString());
        log.setUserId(userId);
        log.setInvoiceId(invoiceId);
        log.setAction(action);
        log.setDetails(details);
        log.setCreatedAt(Instant.now().toString());
        auditRepo.save(log);
    }

    private String normalizeDocType(String raw) {
        if (raw == null || raw.isBlank()) return "SALES";
        String up = raw.trim().toUpperCase();
        return switch (up) {
            case "PROFORMA", "CREDIT_NOTE", "DEBIT_NOTE", "PURCHASE" -> up;
            default -> "SALES";
        };
    }

    private String trimOrNull(String s) {
        return (s != null && !s.isBlank()) ? s.trim() : null;
    }
}
