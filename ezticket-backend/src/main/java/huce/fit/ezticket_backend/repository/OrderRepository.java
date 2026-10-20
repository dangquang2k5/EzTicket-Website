package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * SCRUM-35: bo sung truy van phuc vu luong giu cho / thanh toan / huy don.
 * Cac truy van khoa bi quan (PESSIMISTIC_WRITE) dam bao mot don chi duoc
 * thanh toan hoac huy boi mot request tai mot thoi diem.
 */
@Repository
public interface OrderRepository extends JpaRepository<Order, Long> {

    /** Khoa dong don de tuan tu hoa thanh toan / huy / het han. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.id = :id")
    Optional<Order> findByIdForUpdate(@Param("id") Long id);

    /** GET /api/v1/orders/my (API Spec 8.3). */
    Page<Order> findByUserEmail(String email, Pageable pageable);

    /** Job quet don HOLDING qua han (BR-02). */
    @Query("""
            SELECT o.id FROM Order o
            WHERE o.status = :status AND o.holdExpiresAt IS NOT NULL AND o.holdExpiresAt < :now
            """)
    List<Long> findIdsByStatusAndHoldExpiresAtBefore(@Param("status") OrderStatus status,
                                                     @Param("now") LocalDateTime now);
}
