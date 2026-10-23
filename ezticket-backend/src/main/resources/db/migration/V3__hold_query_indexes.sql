-- SCRUM-21: accelerate inventory aggregation and periodic expiry without changing V1/V2.
CREATE INDEX idx_order_items_ticket_type_order ON order_items(ticket_type_id, order_id);
CREATE INDEX idx_orders_holding_expires_at ON orders(hold_expires_at) WHERE status = 'HOLDING';
