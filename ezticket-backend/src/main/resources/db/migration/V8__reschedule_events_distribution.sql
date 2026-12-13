-- V8: Reschedule events to concentrate mainly between Dec 10 and Dec 30, 2026
-- Remaining events are scattered from late October 2026 to January 2027.

SET LOCAL lock_timeout = '10s';

WITH event_starts AS (
    SELECT 
        e.id AS event_id,
        MIN(es.start_time) AS orig_start
    FROM events e
    JOIN event_showings es ON es.event_id = e.id
    GROUP BY e.id
),
calculated_deltas AS (
    SELECT 
        event_id,
        orig_start,
        CASE
            -- Group A: July 2026 events (bulk cluster) -> Map into Dec 10 - Dec 30, 2026
            WHEN orig_start >= '2026-07-01' AND orig_start < '2026-08-01' THEN
                (make_date(2026, 12, (10 + FLOOR((EXTRACT(DAY FROM orig_start) - 1) * 20.0 / 30.0))::int) - orig_start::date) * INTERVAL '1 day'

            -- Group B: June 2026 events (scattered from late Oct to early Dec)
            WHEN orig_start < '2026-07-01' THEN
                CASE event_id
                    WHEN 72 THEN (make_date(2026, 10, 28) - orig_start::date) * INTERVAL '1 day' -- APL 2026: starts Oct 28
                    WHEN 71 THEN (make_date(2026, 11, 4) - orig_start::date) * INTERVAL '1 day'  -- Regal Fountain: Nov 4
                    WHEN 67 THEN (make_date(2026, 11, 8) - orig_start::date) * INTERVAL '1 day'  -- Cuoc thi Socola: Nov 8
                    WHEN 64 THEN (make_date(2026, 11, 12) - orig_start::date) * INTERVAL '1 day' -- Ganh Hat Ve Khuya: Nov 12
                    ELSE (make_date(2026, 11, 1) - orig_start::date) * INTERVAL '1 day'
                END

            -- Group C: August 2026 event (id 73) -> After December (mid Jan 2027)
            WHEN orig_start >= '2026-08-01' AND orig_start < '2026-09-01' THEN
                (make_date(2027, 1, 16) - orig_start::date) * INTERVAL '1 day'

            -- Group D: Seed events (1, 2, 3, 4, 5) -> Spread across Nov to Dec
            ELSE
                CASE event_id
                    WHEN 1 THEN (make_date(2026, 11, 18) - orig_start::date) * INTERVAL '1 day'
                    WHEN 5 THEN (make_date(2026, 12, 8) - orig_start::date) * INTERVAL '1 day'
                    ELSE INTERVAL '0 days'
                END
        END AS delta
    FROM event_starts
)
UPDATE event_showings es
SET 
    start_time = es.start_time + cd.delta,
    end_time = CASE WHEN es.end_time IS NOT NULL THEN es.end_time + cd.delta ELSE NULL END
FROM calculated_deltas cd
WHERE es.event_id = cd.event_id
  AND cd.delta <> INTERVAL '0 days';

-- Re-open any events that were previously ENDED/CLOSED due to old dates
UPDATE events SET status = 'OPEN' WHERE status = 'ENDED';
UPDATE event_showings SET status = 'OPEN' WHERE event_id IN (30, 35) AND status = 'CLOSED';
