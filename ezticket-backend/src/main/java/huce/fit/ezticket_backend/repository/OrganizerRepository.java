package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.Organizer;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface OrganizerRepository extends JpaRepository<Organizer, Long> {
    Optional<Organizer> findByImportKey(String importKey);
}
