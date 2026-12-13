-- V9: Sync status for past showings and events after V8 schedule distribution.
-- Preserves V8 checksum for existing databases while ensuring events whose showings
-- have all finished before current Vietnam time are marked ENDED (and past OPEN showings CLOSED).

SET LOCAL lock_timeout = '10s';

UPDATE event_showings
SET status = 'CLOSED'
WHERE status = 'OPEN'
  AND COALESCE(end_time, start_time) < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh');

UPDATE events e
SET status = 'ENDED',
    updated_at = NOW()
WHERE e.status = 'OPEN'
  AND EXISTS (
      SELECT 1
      FROM event_showings s
      WHERE s.event_id = e.id
  )
  AND NOT EXISTS (
      SELECT 1
      FROM event_showings s
      WHERE s.event_id = e.id
        AND COALESCE(s.end_time, s.start_time) >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')
  );
