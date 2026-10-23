package huce.fit.ezticket_backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import java.time.LocalDateTime;

@Entity
@Table(name = "organizers")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Organizer {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 150)
    private String name;
    @Column(name = "logo_url", length = 500)
    private String logoUrl;
    @Column(columnDefinition = "TEXT")
    private String description;
    @Column(name = "contact_email", length = 100)
    private String contactEmail;
    @Column(name = "contact_phone", length = 20)
    private String contactPhone;
    @Column(name = "import_key", unique = true, length = 64)
    private String importKey;
    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;
}
