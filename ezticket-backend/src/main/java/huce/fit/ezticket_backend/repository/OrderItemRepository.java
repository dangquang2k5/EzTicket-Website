package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.OrderItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.time.LocalDateTime;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

@Repository
public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {

    @Query("select i from OrderItem i where i.order.id = :orderId order by i.ticketType.id asc, i.id asc")
    List<OrderItem> findByOrderId(@Param("orderId") Long orderId);

    @Query("select distinct i.ticketType.id from OrderItem i where i.order.id = :orderId order by i.ticketType.id")
    List<Long> findTicketTypeIdsByOrderId(@Param("orderId") Long orderId);

    @Query("""
            select coalesce(sum(i.quantity), 0) from OrderItem i
            where i.ticketType.id = :ticketTypeId
              and i.order.status = huce.fit.ezticket_backend.entity.enums.OrderStatus.HOLDING
              and i.order.holdExpiresAt > :now
            """)
    long heldQuantity(@Param("ticketTypeId") Long ticketTypeId, @Param("now") LocalDateTime now);

    @Query("""
            select i.ticketType.id, coalesce(sum(i.quantity), 0) from OrderItem i
            where i.ticketType.id in :ids
              and i.order.status = huce.fit.ezticket_backend.entity.enums.OrderStatus.HOLDING
              and i.order.holdExpiresAt > :now
            group by i.ticketType.id
            """)
    List<Object[]> heldQuantitiesByTicketTypeIds(@Param("ids") Collection<Long> ids, @Param("now") LocalDateTime now);
}
