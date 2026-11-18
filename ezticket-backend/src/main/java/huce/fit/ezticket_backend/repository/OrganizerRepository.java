package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.Organizer;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrganizerRepository extends JpaRepository<Organizer, Long> {
    Optional<Organizer> findFirstByLogoUrlContaining(String fragment);

    Optional<Organizer> findFirstByNameIgnoreCase(String name);
}
