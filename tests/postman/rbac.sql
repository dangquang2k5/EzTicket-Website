-- Use only with the disposable EzTicket lab. The HTTP request runs between
-- separate psql calls, so each change must be committed before the request.
\set ON_ERROR_STOP on
BEGIN;
-- \gset requires exactly one row. An unexpected state aborts this transaction.
SELECT :'phase' = 'apply' AS applying,
       :'phase' = 'restore' AS restoring,
       :'case_id' = '26' AS change_role,
       :'case_id' = '27' AS lock_buyer,
       CASE :'case_id'
           WHEN '28' THEN 'event.create'
           WHEN '29' THEN 'showing.read.all'
           WHEN '30' THEN 'showing.create'
       END AS permission
WHERE current_database() = 'ezticket_api_lab' AND current_user = 'ezlab'
  AND :'rid' ~ '^[a-z0-9]{2,16}$'
  AND :'phase' IN ('apply', 'restore') AND :'case_id' IN ('26','27','28','29','30')
  AND EXISTS (SELECT 1 FROM users WHERE email = 'api.a.' || :'rid' || '@example.test')
\gset

\if :change_role
    UPDATE user_roles r
    SET role_code = CASE WHEN :'applying'::boolean THEN 'USER' ELSE 'ADMIN' END
    FROM users u
    WHERE r.user_id = u.id AND u.email = 'admin.api@example.test'
      AND r.role_code = CASE WHEN :'applying'::boolean THEN 'ADMIN' ELSE 'USER' END
    RETURNING r.user_id AS changed
    \gset
\elif :lock_buyer
    UPDATE users
    SET status = CASE WHEN :'applying'::boolean THEN 'LOCKED' ELSE 'ACTIVE' END
    WHERE email = 'api.a.' || :'rid' || '@example.test'
      AND status = CASE WHEN :'applying'::boolean THEN 'ACTIVE' ELSE 'LOCKED' END
    RETURNING id AS changed
    \gset
\elif :applying
    DELETE FROM role_permissions
    WHERE role_code = 'ADMIN' AND permission_code = :'permission'
    RETURNING permission_code AS changed
    \gset
\else
    INSERT INTO role_permissions (role_code, permission_code)
    VALUES ('ADMIN', :'permission')
    RETURNING permission_code AS changed
    \gset
\endif
COMMIT;
\echo API-:case_id :phase OK

-- Check the persisted result only after committing the restoration, even
-- when an HTTP assertion fails. No failed check can undo the restoration.
\if :restoring
    SELECT 1 AS verified
    WHERE CASE :'case_id'
        WHEN '28' THEN NOT EXISTS (SELECT 1 FROM events WHERE slug = 'api-denied-' || :'rid')
        WHEN '29' THEN (
            SELECT count(*) = 1 AND bool_and(s.start_time = TIMESTAMP '2099-01-11 19:00'
                                             AND s.end_time = TIMESTAMP '2099-01-11 22:00')
            FROM events e JOIN event_showings s ON e.id = s.event_id
            WHERE e.slug = 'api-open-' || :'rid'
        )
        WHEN '30' THEN (
            SELECT count(*) = 1 AND min(e.start_time) = TIMESTAMP '2099-01-12 19:00'
            FROM events e JOIN event_showings s ON e.id = s.event_id
            WHERE e.slug = 'api-open-' || :'rid'
        ) AND EXISTS (
            SELECT 1 FROM events e WHERE e.slug = 'api-draft-' || :'rid'
              AND e.start_time IS NULL AND NOT EXISTS
                (SELECT 1 FROM event_showings s WHERE s.event_id = e.id)
        )
        ELSE true
    END
    \gset
\endif
