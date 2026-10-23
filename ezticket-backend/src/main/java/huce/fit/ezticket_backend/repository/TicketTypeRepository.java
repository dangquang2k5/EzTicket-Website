package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.TicketType;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;

import java.util.Optional;

@Repository
public interface TicketTypeRepository extends JpaRepository<TicketType, Long> {
    boolean existsByShowingIdAndName(Long showingId, String name);
    java.util.List<TicketType> findByShowingIdOrderByIdAsc(Long showingId);

    // PostgreSQL row lock is a second guard if a Redis restart loses an in-flight RLock.
    @Query(value = "SELECT * FROM ticket_types WHERE id = :id FOR UPDATE NOWAIT", nativeQuery = true)
    Optional<TicketType> findByIdForUpdateNowait(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from TicketType t where t.id = :id")
    Optional<TicketType> findByIdForUpdate(@Param("id") Long id);
}
