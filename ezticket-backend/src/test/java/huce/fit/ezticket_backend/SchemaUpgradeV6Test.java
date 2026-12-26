package huce.fit.ezticket_backend;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.util.UUID;
import static org.assertj.core.api.Assertions.*;

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class SchemaUpgradeV6Test {
    private EmbeddedPostgres postgres;
    private Connection connection;
    private JdbcTemplate jdbc;
    private String schema;

    @BeforeAll void startDatabase() throws Exception { postgres = EmbeddedPostgres.builder().start(); }
    @AfterAll void stopDatabase() throws Exception { if (postgres != null) postgres.close(); }

    @BeforeEach void isolatedSchema() throws Exception {
        schema = "upgrade_" + UUID.randomUUID().toString().replace("-", "");
        new JdbcTemplate(postgres.getPostgresDatabase()).execute("create schema " + schema);
        connection = postgres.getPostgresDatabase().getConnection();
        connection.setSchema(schema);
        jdbc = new JdbcTemplate(new SingleConnectionDataSource(connection, true));
    }

    @AfterEach void cleanup() throws Exception {
        if (connection != null) connection.close();
        // Each test owns only this generated schema in its isolated PostgreSQL server.
        if (schema != null) new JdbcTemplate(postgres.getPostgresDatabase()).execute("drop schema " + schema + " cascade");
    }

    private Flyway flyway(String target) {
        var config = Flyway.configure().dataSource(postgres.getPostgresDatabase()).schemas(schema).defaultSchema(schema);
        if (target != null) config.target(target);
        return config.load();
    }

    private void legacyRows() {
        Long category = jdbc.queryForObject("insert into categories(name,slug) values ('Legacy','legacy') returning id", Long.class);
        jdbc.update("insert into users(full_name,email,password_hash) values ('Legacy Buyer','legacy@example.test','hash')");
        jdbc.update("insert into events(category_id,title,slug,venue,start_time,end_time,status) values (?,'Legacy event','legacy-event','HN','2099-01-01 19:00','2099-01-01 22:00','OPEN')", category);
        jdbc.update("insert into ticket_types(event_id,name,price,total_quantity,sold_quantity) values (1,'VIP',100000,100,1)");
        jdbc.update("insert into orders(user_id,order_code,total_amount,status) values (1,'ORD-PAID',100000,'PAID')");
        jdbc.update("insert into orders(user_id,order_code,total_amount,status,hold_expires_at) values (1,'ORD-HOLD',200000,'HOLDING','2099-01-01 18:00')");
        jdbc.update("insert into order_items(order_id,ticket_type_id,quantity,unit_price,subtotal) values (1,1,1,100000,100000),(2,1,2,100000,200000)");
        jdbc.update("insert into tickets(ticket_code,order_id,order_item_id,ticket_type_id,user_id,event_id,qr_payload,qr_signature) values ('LEGACY-TICKET',1,1,1,1,1,'legacy-payload','legacy-signature')");
    }

    private void assertLegacyRowsPreserved() {
        assertThat(jdbc.queryForObject("select count(*) from orders", Integer.class)).isEqualTo(2);
        assertThat(jdbc.queryForObject("select status from orders where id=2", String.class)).isEqualTo("HOLDING");
        assertThat(jdbc.queryForObject("select hold_expires_at::text from orders where id=2", String.class)).isEqualTo("2099-01-01 18:00:00");
        assertThat(jdbc.queryForObject("select sold_quantity from ticket_types where id=1", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select showing_id from ticket_types where id=1", Long.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select qr_signature from tickets where ticket_code='LEGACY-TICKET'", String.class)).isEqualTo("legacy-signature");
        assertThat(jdbc.queryForObject("select sum(subtotal) from order_items", java.math.BigDecimal.class)).isEqualByComparingTo("300000");
        assertThat(jdbc.queryForObject("select count(*) from pg_indexes where schemaname=? and indexname='idx_tickets_code'", Integer.class, schema)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from pg_indexes where schemaname=? and indexname='tickets_ticket_code_key'", Integer.class, schema)).isEqualTo(1);
    }

    @Test void flywayV1UpgradesThroughV6WithoutLosingExistingHoldsAndTickets() {
        flyway("1").migrate();
        legacyRows();
        jdbc.update("insert into users(full_name,email,password_hash,role) values ('Admin','admin@example.test','hash','ADMIN')");
        assertThat(flyway(null).migrate().migrationsExecuted).isEqualTo(12);
        assertThat(jdbc.queryForList("""
                select ur.role_code from users u join user_roles ur on ur.user_id=u.id order by u.id
                """, String.class)).containsExactly("USER", "ADMIN");
        assertLegacyRowsPreserved();
        assertThat(jdbc.queryForObject("select count(*) from flyway_schema_history where version='6' and success", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from flyway_schema_history where version='11' and success", Integer.class)).isEqualTo(1);
        assertThatThrownBy(() -> jdbc.update("update order_items set unit_price=-1 where id=1"))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("update order_items set subtotal=-1 where id=1"))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        flyway(null).validate();
    }

    @Test void manuallyExecutedV1CanBaselineAtOneThenApplyV2ThroughV6() throws Exception {
        String v1 = Files.readString(Path.of("src/main/resources/db/migration/V1__init_schema.sql"), StandardCharsets.UTF_8);
        try (var statement = connection.createStatement()) { statement.execute(v1); }
        legacyRows();
        var flyway = Flyway.configure().dataSource(postgres.getPostgresDatabase()).schemas(schema).defaultSchema(schema)
                .baselineOnMigrate(true).baselineVersion("1").load();
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(12);
        assertThat(jdbc.queryForObject("select version from flyway_schema_history where type='BASELINE' and success", String.class)).isEqualTo("1");
        assertLegacyRowsPreserved();
        flyway.validate();
    }

    @Test void v6RepairsDatesLeftBehindByOldTriggerAndAllowsOnlyDraftsWithoutDates() {
        flyway("5").migrate();
        jdbc.update("insert into events(category_id,title,slug,venue,start_time,status) values (1,'Orphan','orphan','HN','2099-01-01','OPEN')");
        jdbc.update("insert into event_showings(event_id,start_time,end_time) values (1,'2099-01-02 19:00','2099-01-02 22:00')");
        jdbc.update("delete from event_showings where event_id=1");
        assertThat(jdbc.queryForObject("select status from events where id=1", String.class)).isEqualTo("OPEN");
        assertThat(flyway(null).migrate().migrationsExecuted).isEqualTo(8);
        var result = jdbc.queryForMap("select status,start_time,end_time from events where id=1");
        assertThat(result.get("status")).isEqualTo("DRAFT");
        assertThat(result.get("start_time")).isNull();
        assertThat(result.get("end_time")).isNull();
        jdbc.update("insert into events(category_id,title,slug,venue) values (1,'Unscheduled','unscheduled','HN')");
        assertThatThrownBy(() -> jdbc.update("update events set status='OPEN' where slug='unscheduled'"))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("update events set end_time='2099-01-01' where slug='unscheduled'"))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    @Test void negativeLegacyPricesAbortV6WithoutChangingMoneyAndCanBeRetriedAfterCorrection() {
        flyway("1").migrate();
        legacyRows();
        flyway("5").migrate();
        jdbc.update("update order_items set unit_price=-5, subtotal=-5 where id=1");
        assertThatThrownBy(() -> flyway(null).migrate()).isInstanceOf(org.flywaydb.core.api.FlywayException.class);
        assertThat(jdbc.queryForObject("select unit_price from order_items where id=1", java.math.BigDecimal.class)).isEqualByComparingTo("-5");
        assertThat(jdbc.queryForObject("select count(*) from flyway_schema_history where version='6' and success", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select is_nullable from information_schema.columns where table_schema=? and table_name='events' and column_name='start_time'", String.class, schema)).isEqualTo("NO");
        assertThat(jdbc.queryForObject("select count(*) from pg_indexes where schemaname=? and indexname='idx_tickets_code'", Integer.class, schema)).isEqualTo(1);
        // A deliberate correction in this test represents review of the invalid old data.
        jdbc.update("update order_items set unit_price=100000, subtotal=100000 where id=1");
        flyway(null).migrate();
        assertLegacyRowsPreserved();
    }
}
