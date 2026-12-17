-- Read-only reconciliation. Run against the FutureKart schema.
WITH line_totals AS (
    SELECT invoice_id, COUNT(*) AS line_count, SUM(taxable_amount) AS subtotal,
           SUM(discount_amount) AS item_discount, SUM(cgst_amount) AS cgst,
           SUM(sgst_amount) AS sgst, SUM(igst_amount) AS igst,
           SUM(line_total) AS line_total,
           SUM(quantity <= 0 OR unit_price <= 0 OR TRIM(product_name) = ''
               OR line_total <> taxable_amount + cgst_amount + sgst_amount + igst_amount) AS invalid_lines
    FROM invoice_items GROUP BY invoice_id
), allocations AS (
    SELECT a.invoice_id, SUM(a.amount) AS allocated FROM payment_allocations a
    JOIN payments p ON p.id = a.payment_id AND p.user_id = a.user_id AND p.status <> 'REFUNDED'
    GROUP BY a.invoice_id
)
SELECT i.invoice_number, i.id, i.doc_type, i.status,
       CASE WHEN u.email LIKE 'audit-%@example.test' THEN 'AUDIT_FIXTURE' ELSE 'EXISTING' END AS record_group,
       COALESCE(l.line_count, 0) AS item_count, i.total_amount, i.paid_amount, i.balance_due,
       COALESCE(a.allocated, 0) AS allocated, (o.id IS NOT NULL) AS linked_order_found,
       CONCAT_WS(',',
           IF(l.invoice_id IS NULL, 'MISSING_LINES', NULL),
           IF(l.invoice_id IS NOT NULL AND
              (i.subtotal <> l.subtotal OR i.item_discount_total <> l.item_discount
               OR i.cgst_amount <> l.cgst OR i.sgst_amount <> l.sgst OR i.igst_amount <> l.igst
               OR i.total_amount <> GREATEST(0, l.line_total - i.invoice_discount_amount
                   + i.shipping_charges + i.additional_charges) + i.round_off_amount), 'LINE_HEADER_MISMATCH', NULL),
           IF(i.tax_amount <> i.cgst_amount + i.sgst_amount + i.igst_amount, 'TAX_HEADER_MISMATCH', NULL),
           IF(COALESCE(l.invalid_lines, 0) > 0, 'INVALID_LINES', NULL),
           IF(i.status <> 'CANCELLED' AND i.balance_due <> GREATEST(0, i.total_amount - i.paid_amount),
              'BALANCE_MISMATCH', NULL),
           IF(i.paid_amount <> COALESCE(a.allocated, 0), 'PAYMENT_REVIEW', NULL),
           IF(i.order_id IS NOT NULL AND o.id IS NULL, 'ORDER_LINK_MISMATCH', NULL),
           IF(i.parent_invoice_id IS NOT NULL AND parent.id IS NULL, 'PARENT_LINK_MISMATCH', NULL)
       ) AS findings
FROM invoices i
LEFT JOIN line_totals l ON l.invoice_id = i.id
LEFT JOIN allocations a ON a.invoice_id = i.id
LEFT JOIN demo_users u ON u.id = i.user_id
LEFT JOIN orders o ON o.id = i.order_id AND o.user_id = i.user_id
LEFT JOIN invoices parent ON parent.id = i.parent_invoice_id AND parent.user_id = i.user_id
WHERE i.status <> 'DRAFT'
ORDER BY record_group, i.issue_date, i.invoice_number;
