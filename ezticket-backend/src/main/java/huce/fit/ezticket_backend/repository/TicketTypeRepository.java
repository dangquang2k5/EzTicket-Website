package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.TicketType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

@Repository
public interface TicketTypeRepository extends JpaRepository<TicketType, Long> {
    boolean existsByEventIdAndName(Long eventId, String name);

    // PostgreSQL row lock is a second guard if a Redis restart loses an in-flight RLock.
    @Query(value = "SELECT * FROM ticket_types WHERE id = :id FOR UPDATE NOWAIT", nativeQuery = true)
    Optional<TicketType> findByIdForUpdateNowait(@Param("id") Long id);
}
