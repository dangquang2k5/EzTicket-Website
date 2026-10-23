package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.support.IntegrationTestSupport;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import javax.sql.DataSource;
import java.util.UUID;
import static org.assertj.core.api.Assertions.*;

class ShowingMigrationIntegrationTest extends IntegrationTestSupport {
    @Autowired DataSource datasource;

    @Test void v5BackfillsLegacyTicketsWithoutChangingOrderReferences() throws Exception {
        String schema = "test_migration_" + UUID.randomUUID().toString().replace("-", "");
        try {
            Flyway.configure().dataSource(datasource).schemas(schema).defaultSchema(schema).target("4").load().migrate();
            try (var connection = datasource.getConnection()) {
                var jdbc = new JdbcTemplate(new SingleConnectionDataSource(connection, true));
                String previousSchema = connection.getSchema();
                try {
                jdbc.execute("set search_path to " + schema);
                jdbc.update("insert into categories(name,slug) values ('Legacy','legacy')");
                jdbc.update("insert into users(full_name,email,password_hash) values ('Buyer','legacy@example.test','hash')");
                jdbc.update("insert into events(category_id,title,slug,venue,start_time,end_time,status) values (1,'Legacy','legacy','HN','2099-01-01 19:00','2099-01-01 22:00','OPEN')");
                jdbc.update("insert into ticket_types(event_id,name,price,total_quantity,sold_quantity) values (1,'VIP',100000,100,3)");
                jdbc.update("insert into orders(user_id,order_code,total_amount,status,hold_expires_at) values (1,'ORD-LEGACY',200000,'HOLDING','2099-01-01')");
                jdbc.update("insert into order_items(order_id,ticket_type_id,quantity,unit_price,subtotal) values (1,1,2,100000,200000)");
                jdbc.update("insert into tickets(ticket_code,order_id,ticket_type_id,user_id,event_id,qr_payload,qr_signature) values ('OLD-TICKET',1,1,1,1,'payload','signature')");
                Flyway.configure().dataSource(datasource).schemas(schema).defaultSchema(schema).load().migrate();
                assertThat(jdbc.queryForObject("select count(*) from event_showings", Integer.class)).isEqualTo(1);
                assertThat(jdbc.queryForObject("select showing_id from ticket_types where id=1", Long.class)).isEqualTo(1);
                assertThat(jdbc.queryForObject("select sold_quantity from ticket_types where id=1", Integer.class)).isEqualTo(3);
                assertThat(jdbc.queryForObject("select ticket_type_id from order_items where id=1", Long.class)).isEqualTo(1);
                assertThat(jdbc.queryForObject("select qr_signature from tickets where ticket_code='OLD-TICKET'", String.class)).isEqualTo("signature");
                assertThat(jdbc.queryForObject("select count(*) from categories where slug in ('theatersandart','attractionsexperiences','others')", Integer.class)).isEqualTo(3);
                jdbc.update("insert into event_showings(event_id,start_time,end_time) values (1,'2099-02-01 19:00','2099-02-01 22:00')");
                jdbc.update("insert into ticket_types(event_id,showing_id,name,price,total_quantity) values (1,2,'VIP',100000,100)");
                assertThat(jdbc.queryForObject("select end_time::text from events where id=1", String.class)).startsWith("2099-02-01 22:00");
                } finally { connection.setSchema(previousSchema); }
            }
        } finally {
            // Only the isolated schema generated above, never the developer's database/schema.
            new JdbcTemplate(datasource).execute("drop schema if exists " + schema + " cascade");
        }
    }
}
