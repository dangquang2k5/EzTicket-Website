package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.Event;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.domain.Pageable;
import java.util.List;
import java.util.Optional;

@Repository
public interface EventRepository extends JpaRepository<Event, Long> {
    boolean existsBySlug(String slug);

    @EntityGraph(attributePaths = {"category", "organizer"})
    Optional<Event> findBySlug(String slug);

    @EntityGraph(attributePaths = {"category", "organizer"})
    @Query("select e from Event e where e.status <> huce.fit.ezticket_backend.entity.enums.EventStatus.DRAFT order by e.startTime, e.id")
    List<Event> findPublicEvents(Pageable pageable);
}
