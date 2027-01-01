package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * SCRUM-35: bo sung truy van phuc vu luong giu cho / thanh toan / huy don.
 * Cac truy van khoa bi quan (PESSIMISTIC_WRITE) dam bao mot don chi duoc
 * thanh toan hoac huy boi mot request tai mot thoi diem.
 */
@Repository
public interface OrderRepository extends JpaRepository<Order, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from Order o where o.id = :id")
    Optional<Order> findByIdForUpdate(@Param("id") Long id);

    @EntityGraph(attributePaths = {"user"})
    @Query("select o from Order o where o.id = :id")
    Optional<Order> findByIdWithUser(@Param("id") Long id);

    Optional<Order> findByPaymentRequestRef(String paymentRequestRef);

    @Query("select o.id from Order o where o.paymentRequestRef = :reference")
    Optional<Long> findIdByPaymentRequestRef(@Param("reference") String reference);

    boolean existsByPaymentRef(String paymentRef);

    @EntityGraph(attributePaths = {"user", "orderItems", "orderItems.ticketType"})
    @Query("select o from Order o where o.id = :id")
    Optional<Order> findForMail(@Param("id") Long id);

    @EntityGraph(attributePaths = {"user", "orderItems", "orderItems.ticketType", "orderItems.ticketType.event"})
    @Query("select o from Order o where o.id = :id")
    Optional<Order> findDetailById(@Param("id") Long id);

    /** GET /api/orders/my (API Spec 8.3). Paginates at DB level before batch-fetching items to avoid Hibernate in-memory pagination. */
    @EntityGraph(attributePaths = {"user"})
    Page<Order> findByUserEmail(String email, Pageable pageable);

    @EntityGraph(attributePaths = {"user"})
    Page<Order> findByUserEmailAndStatus(String email, OrderStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "orderItems", "orderItems.ticketType", "orderItems.ticketType.event"})
    List<Order> findWithDetailsByIdIn(Collection<Long> ids);

    long countByUserId(Long userId);

    @Query("select o.user.id, count(o) from Order o group by o.user.id")
    List<Object[]> countOrdersGroupedByUserId();

    @Query("select o.status, count(o), coalesce(sum(o.totalAmount), 0) from Order o group by o.status")
    List<Object[]> summarizeByStatus();

    @EntityGraph(attributePaths = {"user", "orderItems", "orderItems.ticketType", "orderItems.ticketType.event"})
    List<Order> findAllByOrderByCreatedAtDescIdDesc();

    boolean existsByOrderItemsTicketTypeEventId(Long eventId);

    interface DueWork {
        boolean getHolds();
        boolean getSchedules();
    }

    // Avoid starting write transactions and issuing an empty UPDATE on every idle tick.
    @Query(value = """
            SELECT EXISTS (SELECT 1 FROM orders WHERE status = 'HOLDING' AND hold_expires_at < :now) AS holds,
                   (EXISTS (SELECT 1 FROM event_showings WHERE status = 'OPEN'
                            AND COALESCE(end_time, start_time) < :now)
                    OR EXISTS (SELECT 1 FROM events e WHERE e.status = 'OPEN'
                               AND EXISTS (SELECT 1 FROM event_showings s WHERE s.event_id = e.id)
                               AND NOT EXISTS (SELECT 1 FROM event_showings s WHERE s.event_id = e.id
                                               AND COALESCE(s.end_time, s.start_time) >= :now))) AS schedules
            """, nativeQuery = true)
    DueWork findDueWork(@Param("now") LocalDateTime now);

    boolean existsByOrderItemsTicketTypeId(Long ticketTypeId);

    /** Job quet don HOLDING qua han (BR-02) - ORDER BY id ASC chong deadlock khi quet song song. */
    @Query("""
            SELECT o.id FROM Order o
            WHERE o.status = :status AND o.holdExpiresAt IS NOT NULL AND o.holdExpiresAt < :now
            ORDER BY o.id ASC
            """)
    List<Long> findIdsByStatusAndHoldExpiresAtBefore(@Param("status") OrderStatus status,
                                                     @Param("now") LocalDateTime now);
}
