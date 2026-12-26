package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.TicketType;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface TicketTypeRepository extends JpaRepository<TicketType, Long> {
    // A concurrent change to category visibility must wait until this hold commits.
    @Query(value = """
            select not c.is_active from categories c join events e on e.category_id = c.id
            where e.id = :eventId for share of c
            """, nativeQuery = true)
    boolean lockAndCheckCategoryDisabled(@Param("eventId") Long eventId);

    boolean existsByShowingIdAndName(Long showingId, String name);

    List<TicketType> findByShowingIdOrderByIdAsc(Long showingId);

    List<TicketType> findByShowingIdInOrderByIdAsc(Collection<Long> showingIds);

    // PostgreSQL row lock is a second guard if a Redis restart loses an in-flight RLock.
    @Query(value = "SELECT * FROM ticket_types WHERE id = :id FOR UPDATE NOWAIT", nativeQuery = true)
    Optional<TicketType> findByIdForUpdateNowait(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from TicketType t where t.id = :id")
    Optional<TicketType> findByIdForUpdate(@Param("id") Long id);
}
