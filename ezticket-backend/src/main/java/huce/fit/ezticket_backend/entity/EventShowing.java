package huce.fit.ezticket_backend.entity;

import huce.fit.ezticket_backend.entity.enums.ShowingStatus;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "event_showings")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class EventShowing {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "event_id", nullable = false)
    private Event event;
    @Column(name = "start_time", nullable = false)
    private LocalDateTime startTime;
    @Column(name = "end_time")
    private LocalDateTime endTime;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20)
    @Builder.Default
    private ShowingStatus status = ShowingStatus.OPEN;
    @OneToMany(mappedBy = "showing") @OrderBy("id ASC")
    @Builder.Default
    private List<TicketType> ticketTypes = new ArrayList<>();
    @Column(name = "ticketbox_id")
    private Long ticketboxId;
    @Column(name = "import_key", length = 100)
    private String importKey;
    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;
}
