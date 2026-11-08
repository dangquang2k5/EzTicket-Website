package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.TicketStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * Ticket repository (hop nhat SCRUM-27 + SCRUM-28 + SCRUM-29 + SCRUM-30).
 * BR-25: check-in is a single atomic UPDATE ... WHERE status='VALID'.
 */
@Repository
public interface TicketRepository extends JpaRepository<Ticket, Long> {

    Optional<Ticket> findByTicketCode(String ticketCode);

    List<Ticket> findByOrderId(Long orderId);

    boolean existsByOrderId(Long orderId);

    @EntityGraph(attributePaths = {"event", "ticketType", "ticketType.showing"})
    List<Ticket> findAllByIdIn(List<Long> ids);

    @Query("""
            SELECT t FROM Ticket t
            JOIN FETCH t.event e JOIN FETCH t.ticketType tt JOIN FETCH tt.showing JOIN FETCH t.user u
            WHERE t.ticketCode = :code
            """)
    Optional<Ticket> findDetailByTicketCode(@Param("code") String code);

    @EntityGraph(attributePaths = {"event", "ticketType", "ticketType.showing"})
    @Query("""
            SELECT t FROM Ticket t
            JOIN t.ticketType tt JOIN tt.showing s
            WHERE t.user.email = :email
              AND (:status IS NULL OR
                CASE
                  WHEN t.status <> huce.fit.ezticket_backend.entity.enums.TicketStatus.VALID THEN t.status
                  WHEN s.status = huce.fit.ezticket_backend.entity.enums.ShowingStatus.CANCELLED
                    THEN huce.fit.ezticket_backend.entity.enums.TicketStatus.CANCELLED
                  WHEN s.endTime < :now THEN huce.fit.ezticket_backend.entity.enums.TicketStatus.EXPIRED
                  ELSE huce.fit.ezticket_backend.entity.enums.TicketStatus.VALID
                END = :status)
              AND (cast(:upcomingAfter as timestamp) IS NULL OR s.startTime > :upcomingAfter)
            """)
    Page<Ticket> searchMine(@Param("email") String email,
                            @Param("status") TicketStatus status,
                            @Param("now") LocalDateTime now,
                            @Param("upcomingAfter") LocalDateTime upcomingAfter,
                            Pageable pageable);

    default Page<Ticket> searchMine(String email, TicketStatus status, LocalDateTime upcomingAfter, Pageable pageable) {
        return searchMine(email, status, LocalDateTime.now(), upcomingAfter, pageable);
    }

    /**
     * BR-25 atomic check-and-set: only one concurrent request flips VALID -&gt; USED.
     *
     * @return 1 when this call performed the check-in, 0 when already used/cancelled/expired.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE Ticket t
            SET t.status = huce.fit.ezticket_backend.entity.enums.TicketStatus.USED,
                t.checkedInAt = :now, t.checkInGate = :gate, t.checkedInBy = :staff
            WHERE t.ticketCode = :code
              AND t.status = huce.fit.ezticket_backend.entity.enums.TicketStatus.VALID
              AND t.ticketType IN (SELECT tt FROM TicketType tt JOIN tt.showing s
                  WHERE s.id = :showingId AND s.status <> huce.fit.ezticket_backend.entity.enums.ShowingStatus.CANCELLED
                    AND (s.endTime IS NULL OR s.endTime >= :now))
            """)
    int checkIn(@Param("code") String code,
                @Param("showingId") Long showingId,
                @Param("now") LocalDateTime now,
                @Param("gate") String gate,
                @Param("staff") User staff);

    /**
     * Variant without staff link (staff email unknown). Keeps the same atomic guarantee.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Ticket t SET t.status = huce.fit.ezticket_backend.entity.enums.TicketStatus.USED, "
            + "t.checkedInAt = :now, t.checkInGate = :gate "
            + "WHERE t.ticketCode = :code "
            + "AND t.status = huce.fit.ezticket_backend.entity.enums.TicketStatus.VALID "
            + "AND t.ticketType IN (SELECT tt FROM TicketType tt JOIN tt.showing s "
            + "WHERE s.id = :showingId AND s.status <> huce.fit.ezticket_backend.entity.enums.ShowingStatus.CANCELLED "
            + "AND (s.endTime IS NULL OR s.endTime >= :now))")
    int checkInWithoutStaff(@Param("code") String code,
                            @Param("showingId") Long showingId,
                            @Param("now") LocalDateTime now,
                            @Param("gate") String gate);

    @Query("SELECT t.id FROM Ticket t WHERE t.user.id = :userId")
    List<Ticket> findByUserId(@Param("userId") Long userId, Pageable pageable);
}
