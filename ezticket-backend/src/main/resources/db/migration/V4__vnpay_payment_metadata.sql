ALTER TABLE orders
    ADD COLUMN payment_request_ref VARCHAR(50),
    ADD COLUMN payment_requested_at TIMESTAMP WITHOUT TIME ZONE,
    ADD COLUMN payment_status VARCHAR(20),
    ADD COLUMN payment_response_code VARCHAR(2),
    ADD COLUMN payment_transaction_status VARCHAR(2),
    ADD CONSTRAINT uq_orders_payment_request_ref UNIQUE (payment_request_ref),
    ADD CONSTRAINT chk_orders_payment_status CHECK
        (payment_status IS NULL OR payment_status IN ('PENDING', 'SUCCEEDED', 'FAILED', 'REVIEW_REQUIRED'));

CREATE INDEX idx_orders_payment_review ON orders(payment_status) WHERE payment_status = 'REVIEW_REQUIRED';
