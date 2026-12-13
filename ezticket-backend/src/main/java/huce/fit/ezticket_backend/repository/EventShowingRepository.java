package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.EventShowing;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EventShowingRepository extends JpaRepository<EventShowing, Long> {
    List<EventShowing> findByEventIdOrderByStartTimeAscIdAsc(Long eventId);

    List<EventShowing> findByEventIdInOrderByStartTimeAscIdAsc(Collection<Long> eventIds);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE EventShowing s
            SET s.status = huce.fit.ezticket_backend.entity.enums.ShowingStatus.CLOSED
            WHERE s.status = huce.fit.ezticket_backend.entity.enums.ShowingStatus.OPEN
              AND COALESCE(s.endTime, s.startTime) < :now
            """)
    int closePastOpenShowings(@Param("now") LocalDateTime now);
}
