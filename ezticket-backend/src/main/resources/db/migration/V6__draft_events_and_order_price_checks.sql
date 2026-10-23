-- V6: policy A for events without showings; enforce non-negative order prices.
-- Keep V1-V5 unchanged for databases whose migrations have already been applied.
SET LOCAL lock_timeout = '10s';

-- Validate existing data. Invalid financial rows abort the migration; never rewrite money.
ALTER TABLE order_items
    ADD CONSTRAINT chk_order_items_unit_price CHECK (unit_price >= 0),
    ADD CONSTRAINT chk_order_items_subtotal CHECK (subtotal >= 0);

-- Only drafts may have no start time, and an end time cannot exist without a start.
ALTER TABLE events ALTER COLUMN start_time DROP NOT NULL;

CREATE OR REPLACE FUNCTION refresh_event_showing_times() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE affected_id BIGINT;
BEGIN
    FOR affected_id IN SELECT DISTINCT id FROM unnest(ARRAY[
        CASE WHEN TG_OP <> 'INSERT' THEN OLD.event_id END,
        CASE WHEN TG_OP <> 'DELETE' THEN NEW.event_id END
    ]) AS ids(id) WHERE id IS NOT NULL ORDER BY id LOOP
        -- Do not conflict with FK KEY SHARE locks when another showing is inserted.
        -- Sort parent IDs to keep the same lock order when moving a showing.
        PERFORM 1 FROM events WHERE id = affected_id FOR NO KEY UPDATE;
        IF NOT FOUND THEN CONTINUE; END IF;

        UPDATE events e SET start_time = bounds.first_start, end_time = bounds.last_end,
            status = CASE WHEN bounds.first_start IS NULL THEN 'DRAFT' ELSE e.status END,
            updated_at = NOW()
        FROM (SELECT MIN(start_time) first_start, MAX(COALESCE(end_time, start_time)) last_end
              FROM event_showings WHERE event_id = affected_id) bounds
        WHERE e.id = affected_id;
    END LOOP;
    RETURN NULL;
END;
$$;

-- Repair the old V5 case where deleting every showing left stale event dates.
UPDATE events e SET start_time = NULL, end_time = NULL, status = 'DRAFT', updated_at = NOW()
WHERE NOT EXISTS (SELECT 1 FROM event_showings s WHERE s.event_id = e.id);

ALTER TABLE events ADD CONSTRAINT chk_events_schedule_presence CHECK (
    start_time IS NOT NULL OR (status = 'DRAFT' AND end_time IS NULL)
);

-- ticket_code UNIQUE already provides its unique B-tree index.
DROP INDEX IF EXISTS idx_tickets_code;
