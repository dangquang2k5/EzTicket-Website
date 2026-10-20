package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.TicketType;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface TicketTypeRepository extends JpaRepository<TicketType, Long> {
    boolean existsByEventIdAndName(Long eventId, String name);

    /**
     * SCRUM-35: khoa bi quan hang ve truoc khi tru sold_quantity.
     * Day la chot chan cuoi cung chong overbooking o tang DB.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM TicketType t WHERE t.id = :id")
    Optional<TicketType> findByIdForUpdate(@Param("id") Long id);
}
