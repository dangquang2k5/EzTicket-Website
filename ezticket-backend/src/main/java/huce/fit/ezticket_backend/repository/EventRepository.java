package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.Event;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.domain.Pageable;
import java.util.List;
import java.util.Optional;
import java.time.LocalDateTime;
import org.springframework.data.repository.query.Param;

@Repository
public interface EventRepository extends JpaRepository<Event, Long> {
    boolean existsBySlug(String slug);

    long countByCategoryId(Long categoryId);

    @EntityGraph(attributePaths = {"category", "organizer"})
    List<Event> findAllByOrderByCreatedAtDescIdDesc();

    @EntityGraph(attributePaths = {"category", "organizer"})
    Optional<Event> findBySlug(String slug);

    @EntityGraph(attributePaths = {"category", "organizer"})
    @Query("""
            select e from Event e where e.status <> huce.fit.ezticket_backend.entity.enums.EventStatus.DRAFT
            order by case when e.status = huce.fit.ezticket_backend.entity.enums.EventStatus.OPEN
                and exists (select 1 from EventShowing s where s.event = e and s.startTime > :now
                    and s.status = huce.fit.ezticket_backend.entity.enums.ShowingStatus.OPEN)
                then 0 else 1 end, e.startTime, e.id
            """)
    List<Event> findPublicEvents(@Param("now") LocalDateTime now, Pageable pageable);
}
