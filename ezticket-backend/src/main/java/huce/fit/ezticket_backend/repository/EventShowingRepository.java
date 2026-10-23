package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.EventShowing;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface EventShowingRepository extends JpaRepository<EventShowing, Long> {
    List<EventShowing> findByEventIdOrderByStartTimeAscIdAsc(Long eventId);
}
