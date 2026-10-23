package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.EventShowing;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.LocalDateTime;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;

class DraftEventScheduleIntegrationTest extends DatabaseTestSupport {
    @Autowired PlatformTransactionManager transactions;

    private EventShowing showing(int day) {
        var start = LocalDateTime.of(2099, 12, day, 19, 0);
        return showings.save(EventShowing.builder().event(event).startTime(start).endTime(start.plusHours(2)).build());
    }

    private void assertUnscheduled(Long id) {
        var current = events.findById(id).orElseThrow();
        assertThat(current.getStatus()).isEqualTo(EventStatus.DRAFT);
        assertThat(current.getStartTime()).isNull();
        assertThat(current.getEndTime()).isNull();
    }

    @Test void draftWithoutDatesPersistsThroughJpaButCannotBePublishedWithoutAStart() {
        var draft = events.save(Event.builder().category(event.getCategory()).title("Draft without dates")
                .slug("draft-without-dates").venue("HN").build());
        assertUnscheduled(draft.getId());
        assertThat(get("/api/events/by-slug/" + draft.getSlug(), null).getStatusCode().value()).isEqualTo(404);
        draft.setStatus(EventStatus.OPEN);
        assertThatThrownBy(() -> events.saveAndFlush(draft)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertUnscheduled(draft.getId());
    }

    @Test void deletingLastShowingClearsDatesHidesPublicEventAndReschedulingKeepsDraftUntilPublished() {
        var first = showing(1);
        var last = showing(2);
        showings.deleteById(first.getId());
        assertThat(events.findById(event.getId()).orElseThrow().getStartTime()).isEqualTo(last.getStartTime());
        showings.deleteById(last.getId());
        assertUnscheduled(event.getId());
        assertThat(get("/api/events/by-slug/" + event.getSlug(), null).getStatusCode().value()).isEqualTo(404);
        assertThat(get("/api/events/" + event.getId() + "/inventory", null).getStatusCode().value()).isEqualTo(404);
        assertThat(get("/api/events", null).getBody().path("data").size()).isZero();

        var replacement = showing(3);
        var current = events.findById(event.getId()).orElseThrow();
        assertThat(current.getStatus()).isEqualTo(EventStatus.DRAFT);
        assertThat(current.getStartTime()).isEqualTo(replacement.getStartTime());
        assertThat(get("/api/events/by-slug/" + event.getSlug(), null).getStatusCode().value()).isEqualTo(404);
        current.setStatus(EventStatus.OPEN);
        events.save(current);
        assertThat(get("/api/events/by-slug/" + event.getSlug(), null).getStatusCode().value()).isEqualTo(200);
    }

    @Test void movingLastShowingResetsOldEventAndUpdatesNewEventWithoutPublishingIt() {
        var showing = showing(1);
        var destination = events.save(Event.builder().category(event.getCategory()).title("Destination")
                .slug("destination").venue("HN").build());
        jdbc.update("update event_showings set event_id=? where id=?", destination.getId(), showing.getId());
        assertUnscheduled(event.getId());
        var current = events.findById(destination.getId()).orElseThrow();
        assertThat(current.getStatus()).isEqualTo(EventStatus.DRAFT);
        assertThat(current.getStartTime()).isEqualTo(showing.getStartTime());
        assertThat(current.getEndTime()).isEqualTo(showing.getEndTime());
    }

    @Test void rollingBackLastShowingDeletionAlsoRestoresEventDatesAndStatus() {
        var showing = showing(1);
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            jdbc.update("delete from event_showings where id=?", showing.getId());
            assertThat(jdbc.queryForObject("select status from events where id=?", String.class, event.getId())).isEqualTo("DRAFT");
            assertThat(jdbc.queryForObject("select start_time from events where id=?", LocalDateTime.class, event.getId())).isNull();
            status.setRollbackOnly();
        });
        var current = events.findById(event.getId()).orElseThrow();
        assertThat(current.getStatus()).isEqualTo(EventStatus.OPEN);
        assertThat(current.getStartTime()).isEqualTo(showing.getStartTime());
        assertThat(showings.existsById(showing.getId())).isTrue();
    }

    @Test void concurrentDeletionOfRemainingShowingsLeavesDraftWithNoStaleDates() throws Exception {
        var first = showing(1);
        var second = showing(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var ready = new CountDownLatch(2);
            var start = new CountDownLatch(1);
            Callable<Void> deleteFirst = () -> { ready.countDown(); start.await(); deleteInTransaction(first.getId()); return null; };
            Callable<Void> deleteSecond = () -> { ready.countDown(); start.await(); deleteInTransaction(second.getId()); return null; };
            var one = pool.submit(deleteFirst);
            var two = pool.submit(deleteSecond);
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            one.get(10, TimeUnit.SECONDS);
            two.get(10, TimeUnit.SECONDS);
        }
        assertUnscheduled(event.getId());
        assertThat(showings.count()).isZero();
    }

    private void deleteInTransaction(Long showingId) {
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            jdbc.execute("set local lock_timeout='5s'");
            jdbc.update("delete from event_showings where id=?", showingId);
        });
    }
}
