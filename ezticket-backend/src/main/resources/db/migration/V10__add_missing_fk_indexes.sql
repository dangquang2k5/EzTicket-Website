-- V10: Add missing foreign key indexes for order_items and tickets to optimize joins,
-- cascade checks, and mail/detail lookups on large datasets.

SET LOCAL lock_timeout = '10s';

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
    ON order_items (order_id);

CREATE INDEX IF NOT EXISTS idx_tickets_order_id
    ON tickets (order_id);

CREATE INDEX IF NOT EXISTS idx_tickets_ticket_type_id
    ON tickets (ticket_type_id);
