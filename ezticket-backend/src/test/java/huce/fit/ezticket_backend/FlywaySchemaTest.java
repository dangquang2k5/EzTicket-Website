package huce.fit.ezticket_backend;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.assertj.core.api.Assertions.*;

/** Verify the migrated schema on isolated PostgreSQL without an external SQL snapshot. */
class FlywaySchemaTest {
    @Test void migrationsSupportShowingConstraintsAndDraftEvents() throws Exception {
        try (var postgres = EmbeddedPostgres.builder().start()) {
            var datasource = postgres.getPostgresDatabase();
            var jdbc = new JdbcTemplate(datasource);
            var flyway = Flyway.configure().dataSource(datasource).load();
            flyway.migrate();
            assertThat(jdbc.queryForObject("select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE' and table_name <> 'flyway_schema_history'", Integer.class)).isEqualTo(14);
            assertThat(jdbc.queryForObject("select count(*) from categories", Integer.class)).isEqualTo(3);

            Long event = jdbc.queryForObject("insert into events(category_id,title,slug,venue,start_time) values (1,'Schema test','schema-test','HN','2099-01-01') returning id", Long.class);
            Long first = jdbc.queryForObject("insert into event_showings(event_id,start_time,end_time) values (?,'2099-01-02 19:00','2099-01-02 22:00') returning id", Long.class, event);
            Long second = jdbc.queryForObject("insert into event_showings(event_id,start_time,end_time) values (?,'2099-01-03 19:00','2099-01-03 22:00') returning id", Long.class, event);
            assertThat(jdbc.queryForObject("select start_time::text from events where id=?", String.class, event)).isEqualTo("2099-01-02 19:00:00");
            assertThat(jdbc.queryForObject("select end_time::text from events where id=?", String.class, event)).isEqualTo("2099-01-03 22:00:00");
            jdbc.update("insert into ticket_types(event_id,showing_id,name,price,total_quantity) values (?,?,'VIP',100000,100)", event, first);
            jdbc.update("insert into ticket_types(event_id,showing_id,name,price,total_quantity) values (?,?,'VIP',150000,100)", event, second);
            assertThatThrownBy(() -> jdbc.update("insert into ticket_types(event_id,showing_id,name,price,total_quantity) values (?,?,'VIP',100000,100)", event, first))
                    .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            Long other = jdbc.queryForObject("insert into events(category_id,title,slug,venue,start_time) values (1,'Other','other','HN','2099-01-01') returning id", Long.class);
            assertThatThrownBy(() -> jdbc.update("insert into ticket_types(event_id,showing_id,name,price,total_quantity) values (?,?,'Wrong event',100000,100)", other, first))
                    .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);

            Long draft = jdbc.queryForObject("insert into events(category_id,title,slug,venue) values (1,'No schedule','no-schedule','HN') returning id", Long.class);
            Long temporaryShowing = jdbc.queryForObject("insert into event_showings(event_id,start_time) values (?,'2099-02-01') returning id", Long.class, draft);
            jdbc.update("update events set status='OPEN' where id=?", draft);
            jdbc.update("delete from event_showings where id=?", temporaryShowing);
            var unscheduled = jdbc.queryForMap("select status,start_time,end_time from events where id=?", draft);
            assertThat(unscheduled.get("status")).isEqualTo("DRAFT");
            assertThat(unscheduled.get("start_time")).isNull();
            assertThat(unscheduled.get("end_time")).isNull();
            assertThatThrownBy(() -> jdbc.update("update events set status='OPEN' where id=?", draft))
                    .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);

            Long buyer = jdbc.queryForObject("""
                    with account as (
                        insert into users(full_name,email,password_hash) values ('Buyer','schema@example.test','hash') returning id
                    )
                    insert into user_roles (user_id, role_code) select id, 'USER' from account returning user_id
                    """, Long.class);
            assertThatThrownBy(() -> jdbc.update("delete from user_roles where user_id=?", buyer))
                    .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            Long order = jdbc.queryForObject("insert into orders(user_id,order_code) values (?,'ORDER-SCHEMA') returning id", Long.class, buyer);
            Long tier = jdbc.queryForObject("select id from ticket_types where showing_id=?", Long.class, first);
            assertThatThrownBy(() -> jdbc.update("insert into order_items(order_id,ticket_type_id,quantity,unit_price,subtotal) values (?,?,1,-1,0)", order, tier))
                    .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update("insert into order_items(order_id,ticket_type_id,quantity,unit_price,subtotal) values (?,?,1,0,-1)", order, tier))
                    .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            jdbc.update("insert into order_items(order_id,ticket_type_id,quantity,unit_price,subtotal) values (?,?,1,0,0)", order, tier);

            // Re-running Flyway does not reapply migrations already recorded as successful.
            assertThat(flyway.migrate().migrationsExecuted).isZero();
            flyway.validate();
            assertThat(jdbc.queryForObject("select version from flyway_schema_history where success order by installed_rank desc limit 1", String.class)).isEqualTo("13");
        }
    }
}
