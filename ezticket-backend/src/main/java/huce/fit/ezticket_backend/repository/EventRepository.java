package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.Event;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.domain.Pageable;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.time.LocalDateTime;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;

@Repository
public interface EventRepository extends JpaRepository<Event, Long> {
    boolean existsBySlug(String slug);

    @Query("select e.id from Event e where e.category.id = :categoryId")
    java.util.Set<Long> findIdsByCategoryId(@Param("categoryId") Long categoryId);

    long countByCategoryId(Long categoryId);

    @Query("select e.category.id, count(e) from Event e where e.category.id is not null group by e.category.id")
    List<Object[]> countEventsGroupedByCategoryId();

    @Query("""
            select e.category.id, count(e) from Event e
            where e.category.active = true and e.status <> huce.fit.ezticket_backend.entity.enums.EventStatus.DRAFT
            group by e.category.id
            """)
    List<Object[]> countPublicEventsGroupedByCategoryId();

    long countByCategoryIdAndStatusNot(Long categoryId, huce.fit.ezticket_backend.entity.enums.EventStatus status);

    Optional<Event> findFirstByBannerUrlContaining(String fragment);

    @EntityGraph(attributePaths = {"category", "organizer"})
    List<Event> findAllByOrderByCreatedAtDescIdDesc();

    @EntityGraph(attributePaths = {"category", "organizer"})
    Optional<Event> findBySlug(String slug);

    @EntityGraph(attributePaths = {"category", "organizer"})
    @Query("""
            select e from Event e where e.category.active = true and e.status <> huce.fit.ezticket_backend.entity.enums.EventStatus.DRAFT
            order by case when e.status = huce.fit.ezticket_backend.entity.enums.EventStatus.OPEN
                and exists (select 1 from EventShowing s where s.event = e and s.startTime > :now
                    and s.status = huce.fit.ezticket_backend.entity.enums.ShowingStatus.OPEN)
                then 0 else 1 end, e.startTime, e.id
            """)
    List<Event> findPublicEvents(@Param("now") LocalDateTime now, Pageable pageable);

    @Query("""
            select e.id from Event e
            where e.status = huce.fit.ezticket_backend.entity.enums.EventStatus.OPEN
              and exists (select 1 from EventShowing s where s.event = e)
              and not exists (select 1 from EventShowing s where s.event = e and coalesce(s.endTime, s.startTime) >= :now)
            """)
    List<Long> findOpenEventIdsWithAllShowingsEndedBefore(@Param("now") LocalDateTime now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update Event e
            set e.status = huce.fit.ezticket_backend.entity.enums.EventStatus.ENDED,
                e.updatedAt = :now
            where e.id in :ids
              and e.status = huce.fit.ezticket_backend.entity.enums.EventStatus.OPEN
            """)
    int markEventsEnded(@Param("ids") Collection<Long> ids, @Param("now") LocalDateTime now);
}
