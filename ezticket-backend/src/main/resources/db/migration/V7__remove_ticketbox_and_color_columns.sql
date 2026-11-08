-- V7: Remove Ticketbox ETL metadata columns and ticket_types.color
SET LOCAL lock_timeout = '10s';

-- 1. Remove from events
ALTER TABLE events DROP CONSTRAINT IF EXISTS events_ticketbox_id_key;
ALTER TABLE events DROP COLUMN IF EXISTS ticketbox_id;

-- 2. Remove from event_showings
ALTER TABLE event_showings DROP CONSTRAINT IF EXISTS uq_showings_event_source;
ALTER TABLE event_showings DROP CONSTRAINT IF EXISTS uq_showings_event_import_key;
ALTER TABLE event_showings DROP COLUMN IF EXISTS ticketbox_id;
ALTER TABLE event_showings DROP COLUMN IF EXISTS import_key;

-- 3. Remove from ticket_types
ALTER TABLE ticket_types DROP CONSTRAINT IF EXISTS uq_ticket_types_showing_source;
ALTER TABLE ticket_types DROP COLUMN IF EXISTS ticketbox_id;
ALTER TABLE ticket_types DROP COLUMN IF EXISTS color;

-- 4. Remove from organizers
ALTER TABLE organizers DROP CONSTRAINT IF EXISTS organizers_import_key_key;
ALTER TABLE organizers DROP COLUMN IF EXISTS import_key;
